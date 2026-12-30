"""Several projects from one export: a copy of main.py per project under /p/<id>/, and one sign-in for all of them.

Each copy has its own FIN reads, caches, alarms and control. "/" serves the projects map and has no FIN data or control route.
"""
from __future__ import annotations

import asyncio
import html
import importlib.util
import json
import os
import re
import secrets
import sys
import time
from contextlib import AsyncExitStack, asynccontextmanager
from types import ModuleType
from typing import Optional

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from fin.client import FinScramClient

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.join(BACKEND_DIR, "static")
PROJECTS_DIR = os.path.join(BACKEND_DIR, "projects")
PROJECTS_JSON = os.path.join(BACKEND_DIR, "projects.json")
PROJECT_ID = re.compile(r"[A-Za-z0-9_-]{1,100}")
PROJECT_PATH = re.compile(r"/p/([^/]+)(/.*)?", re.DOTALL)
SIGN_IN_PATHS = {"/api/auth/login", "/api/fin/login"}
SIGN_OUT_PATHS = {"/api/auth/logout", "/api/fin/logout"}
# The Studio's own routes: they would point a copy at another project
STUDIO_PATHS = {"/api/fin/project-settings"}
REFUSED_FOR_S = 30


class Site:
    """One project: its copy of main.py and the FIN server its settings name."""

    def __init__(self, entry: dict, module: ModuleType):
        self.id: str = entry["id"]
        self.module = module
        self.server = ""
        self.refused: dict[str, tuple[float, str]] = {}
        self.opening: dict[str, asyncio.Lock] = {}


def _load_copy(project_id: str) -> ModuleType:
    # From the file, never the compiled module: a compiled module has one set of globals, so projects would share it
    name = f"eko_project_{project_id}"
    source = os.path.join(BACKEND_DIR, "main.py")
    spec = importlib.util.spec_from_file_location(name, source if os.path.isfile(source) else source + "c")
    module = importlib.util.module_from_spec(spec)
    module.PROJECT_DIR = os.path.join(PROJECTS_DIR, project_id)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


def _load_sites() -> tuple[dict, dict[str, Site]]:
    with open(PROJECTS_JSON, encoding="utf-8-sig") as handle:
        export = json.load(handle)
    listed = export["projects"]
    sites: dict[str, Site] = {}
    for entry in listed:
        project_id = entry.get("id")
        if not isinstance(project_id, str) or not PROJECT_ID.fullmatch(project_id) or project_id in sites:
            raise RuntimeError(f"projects.json lists an invalid or repeated project id: {project_id!r}")
        if not os.path.isfile(os.path.join(PROJECTS_DIR, project_id, "project.json")):
            raise RuntimeError(f"projects/{project_id}/project.json is missing. Extract the ZIP again.")
        sites[project_id] = Site(entry, _load_copy(project_id))
    if not sites:
        raise RuntimeError("projects.json lists no project.")
    return export, sites


EXPORT, SITES = _load_sites()
ANY = next(iter(SITES.values())).module

# sha256(session token) -> {"expires_at", "logins": {the FIN server a project's settings name: FinScramClient}}
SIGN_INS: dict[str, dict] = {}


def _norm(url: Optional[str]) -> str:
    return (url or "").strip().rstrip("/")


def _key_of(request: Request) -> Optional[str]:
    token = request.cookies.get(ANY.SESSION_COOKIE)
    return ANY._token_key(token) if token else None


async def _forget(key: str) -> None:
    signed = SIGN_INS.pop(key, None)
    for site in SITES.values():
        site.refused.pop(key, None)
        site.opening.pop(key, None)
        if key in site.module.SESSIONS:
            await site.module.sign_out(key)
    for fin in (signed or {}).get("logins", {}).values():
        await fin.close()


async def _signed_in(key: Optional[str]) -> Optional[dict]:
    for old in [k for k, v in SIGN_INS.items() if v["expires_at"] <= time.time()]:
        await _forget(old)
    return SIGN_INS.get(key) if key else None


async def _open(site: Site, key: str, signed: dict) -> Optional[str]:
    """Open the project for a signed-in browser when its copy does not know it yet. Returns why FIN refuses, or None."""
    copy = site.module
    fin = signed["logins"].get(site.server)
    ready = key in copy.SESSIONS and copy.client and copy.client.is_authenticated
    if ready or not fin:
        return None
    async with site.opening.setdefault(key, asyncio.Lock()):
        if key in copy.SESSIONS and copy.client and copy.client.is_authenticated:
            return None
        until, why = site.refused.get(key, (0.0, ""))
        if time.monotonic() < until:
            return why
        why = await copy.open_for(key, fin, signed["expires_at"])
        if SIGN_INS.get(key) is not signed:   # signed out meanwhile
            await copy.sign_out(key)
        elif why == "ended":
            signed["logins"].pop(site.server, None)
            await fin.close()
        elif why:
            site.refused[key] = (time.monotonic() + (REFUSED_FOR_S if why != "no_answer" else 3), why)
        return why


@asynccontextmanager
async def _lifespan(_app: FastAPI):
    async with AsyncExitStack() as stack:
        for site in SITES.values():
            await stack.enter_async_context(site.module.app.router.lifespan_context(site.module.app))
            site.server = _norm(site.module.FIN_SERVER_URL)
        yield
        for key in list(SIGN_INS):
            await _forget(key)


front = FastAPI(title="EKO projects", lifespan=_lifespan)
front.add_middleware(ANY.PathScopedGZipMiddleware, minimum_size=1024)


class SignIn(BaseModel):
    username: str
    password: str
    server_url: Optional[str] = None


@front.post("/api/auth/login")
@front.post("/api/fin/login")
async def sign_in(req: SignIn, request: Request, response: Response):
    """One FIN sign-in for every project on that FIN server. From a project's page it opens that project too."""
    site: Optional[Site] = request.scope.get("eko_site")
    named = site.server if site else next(iter(SITES.values())).server
    typed = _norm(req.server_url)
    fin = FinScramClient(typed or named, "")
    if not await fin.authenticate(req.username, req.password):
        await fin.close()
        raise HTTPException(status_code=401, detail="Authentication failed")
    await fin.check_superuser()

    key = _key_of(request)
    signed = await _signed_in(key)
    if signed and named not in signed["logins"]:
        signed["logins"][named] = fin
    else:
        if key:
            await _forget(key)
        token, ttl = secrets.token_urlsafe(32), ANY._session_seconds()
        key = ANY._token_key(token)
        signed = SIGN_INS[key] = {"expires_at": time.time() + ttl, "logins": {named: fin}}
        ANY.set_session_cookie(request, response, token, ttl)

    if site:
        why = await _open(site, key, signed)
        if why:
            status_code, detail = site.module.SITE_REFUSALS["refused" if why == "ended" else why]
            response.status_code = status_code
            return {"detail": detail}
    return {"status": "success", "message": f"Authenticated as {req.username}"}


@front.post("/api/auth/logout")
@front.post("/api/fin/logout")
async def sign_out(request: Request, response: Response):
    key = _key_of(request)
    if key:
        await _forget(key)
    response.delete_cookie(ANY.SESSION_COOKIE, path="/")
    return {"status": "signed_out"}


@front.get("/api/auth/status")
async def status(request: Request):
    first = next(iter(SITES.values()))
    return {"authenticated": bool(await _signed_in(_key_of(request))), "project": "", "server_url": first.server, "display_name": ""}


@front.get("/api/auth/me")
async def me(request: Request):
    signed = await _signed_in(_key_of(request))
    if not signed:
        return JSONResponse({"error": "session_required", "message": "Sign in to open a project."}, status_code=401)
    return {"user_id": next(iter(signed["logins"].values())).username, "site": "", "role": None}


front.get("/__eko/instance")(ANY.eko_instance)


@front.get("/projects.json")
async def projects():
    return JSONResponse({"projects": EXPORT["projects"]}, headers={"Cache-Control": "no-store"})


@front.get("/login")
async def login_page():
    return FileResponse(os.path.join(BACKEND_DIR, "login.html"), media_type="text/html", headers={"Cache-Control": "no-store"})


def _page_marks() -> str:
    look = EXPORT.get("look") or {}
    marks = {"projects": "hub", "look": f"{look.get('mode', '2d')} {look.get('theme', 'dark')}", "exported": EXPORT.get("exportedAt", "")}
    return " ".join(f'data-eko-{name}="{html.escape(str(value))}"' for name, value in marks.items())


def _viewer_page() -> HTMLResponse:
    with open(os.path.join(STATIC_DIR, "viewer.html"), encoding="utf-8") as handle:
        page = handle.read()
    # One cached copy of the viewer's own files for every project; the project's files stay relative to its page
    page = page.replace('="./', '="/').replace("<html", f"<html {_page_marks()}", 1)
    return HTMLResponse(page, headers={"Cache-Control": "no-store, must-revalidate"})


@front.get("/")
@front.get("/viewer.html")
async def viewer():
    return _viewer_page()


if os.path.isdir(STATIC_DIR):
    front.mount("/", StaticFiles(directory=STATIC_DIR), name="static")


class ProjectHub:
    """Sends /p/<id>/... to that project's copy with the paths main.py already has; everything else goes to `front`."""

    async def __call__(self, scope, receive, send):
        found = PROJECT_PATH.fullmatch(scope["path"]) if scope["type"] == "http" else None
        if not found:
            await front(scope, receive, send)
            return
        site, path = SITES.get(found[1]), found[2]
        answer: Optional[Response] = None
        if not site:
            answer = JSONResponse({"detail": "This export has no such project."}, status_code=404)
        elif not path:
            answer = RedirectResponse(f"/p/{site.id}/")
        elif path in ("/", "/viewer.html"):
            answer = _viewer_page()
        elif path in STUDIO_PATHS:
            answer = JSONResponse({"detail": "Not available in an export."}, status_code=404)
        elif path in SIGN_IN_PATHS or path in SIGN_OUT_PATHS:
            await front({**scope, "path": path, "raw_path": path.encode(), "eko_site": site}, receive, send)
            return
        elif path.startswith("/api/"):
            answer = await self._opened(site, path, Request(scope))
        if answer is None:
            await site.module.app({**scope, "path": path, "raw_path": path.encode(), "root_path": ""}, receive, send)
        else:
            await answer(scope, receive, send)

    async def _opened(self, site: Site, path: str, request: Request) -> Optional[Response]:
        key = _key_of(request)
        signed = await _signed_in(key)
        why = await _open(site, key, signed) if signed else None
        if not why or path == "/api/auth/status":
            return None
        if why == "ended":
            return JSONResponse({"detail": "Your FIN sign-in has ended. Sign in again.", "error": "session_expired"}, status_code=401)
        status_code, detail = site.module.SITE_REFUSALS[why]
        return JSONResponse({"detail": detail, "error": why}, status_code=status_code)


app = ProjectHub()
