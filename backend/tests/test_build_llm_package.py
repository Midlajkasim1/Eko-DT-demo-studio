"""scripts/build_llm_package.py: reuses the model of the running eko-dt-ollama container, else downloads into a temporary volume.

Run from backend/:   python -m unittest tests.test_build_llm_package
No real Docker: FakeDocker records every command and writes a small real tar where `docker cp` / `docker save` would.
"""
import importlib.util
import io
import json
import os
import sys
import tarfile
import tempfile
import unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
SPEC = importlib.util.spec_from_file_location("build_llm_package", os.path.join(os.path.dirname(HERE), "..", "scripts", "build_llm_package.py"))
bld = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(bld)

IMAGE, MODEL, CTR = bld.IMAGE, bld.local_ai_setup.MODEL, bld.ld.CONTAINER
LIST_OK = f"NAME ID SIZE MODIFIED\n{MODEL} 359d7dd4bcda 2.5 GB 6 minutes ago\n"


def store_tar() -> bytes:
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w") as t:
        for name, data in (("models/manifests/registry.ollama.ai/library/qwen3/4b", b"{}"), ("models/blobs/sha256-abc", b"weights")):
            info = tarfile.TarInfo(name)
            info.size = len(data)
            t.addfile(info, io.BytesIO(data))
    return buf.getvalue()


class FakeDocker:
    def __init__(self, running=True, models_listed=LIST_OK, image=True, tar=None):
        self.running, self.models_listed, self.image, self.tar = running, models_listed, image, store_tar() if tar is None else tar
        self.log = []

    def __call__(self, cmd, stdout=None, **kw):
        self.log.append(cmd[1:])
        a = cmd[1:]
        ok = lambda out="": mock.Mock(returncode=0, stdout=out, stderr="")  # noqa: E731
        if a[0] == "inspect":
            return ok("true\n") if self.running else mock.Mock(returncode=1, stdout="", stderr="No such object")
        if a[:2] == ["exec", CTR] or (a[0] == "exec" and a[2:] == ["ollama", "list"]):
            return ok(self.models_listed)
        if a[:2] == ["image", "inspect"]:
            return ok("sha256:abc\n") if self.image else mock.Mock(returncode=1, stdout="", stderr="")
        if a[0] == "pull":
            self.image = True
        if a[0] == "cp":
            stdout.write(self.tar)
        if a[0] == "save":
            with open(a[2], "wb") as f:
                f.write(b"image")
        return ok()


def build(fake):
    out = os.path.join(tempfile.mkdtemp(), "eko-llm")
    with mock.patch.object(bld.subprocess, "run", fake), mock.patch.object(bld.time, "sleep"):
        bld.main(["--out", out])
    return out


class BuildLlmPackage(unittest.TestCase):
    def mutating_commands_on_existing(self, fake):
        return [a for a in fake.log if (CTR in a and a[0] in ("rm", "stop", "restart", "kill", "run", "pull", "volume")) or bld.ld.VOLUME in " ".join(a)]

    def test_reuses_running_container_model(self):
        fake = FakeDocker()
        out = build(fake)
        self.assertIn(["cp", f"{CTR}:/root/.ollama/models", "-"], fake.log)
        self.assertFalse([a for a in fake.log if a[0] in ("pull", "run") or (a[0] == "exec" and "pull" in a)])
        self.assertEqual(self.mutating_commands_on_existing(fake), [])
        self.assertFalse([a for a in fake.log if a[0] == "volume" or a[:2] == ["rm", "-f"]])
        self.check_package(out)

    def test_falls_back_when_container_missing_or_without_model(self):
        for fake in (FakeDocker(running=False), FakeDocker(models_listed="NAME ID SIZE MODIFIED\nother:1b x 1 GB now\n")):
            out = build(fake)
            self.assertTrue([a for a in fake.log if a[0] == "run" and f"{bld.BUILD_VOLUME}:/root/.ollama" in a])
            self.assertTrue([a for a in fake.log if a[0] == "exec" and "pull" in a and MODEL in a])
            self.assertEqual(self.mutating_commands_on_existing(fake), [])
            removed = [a[2] for a in fake.log if a[:2] == ["rm", "-f"]]
            self.assertTrue(removed and all(n.startswith("eko-llm-build-") for n in removed))
            self.check_package(out)

    def test_local_image_is_not_pulled_but_missing_image_is(self):
        have, missing = FakeDocker(), FakeDocker(image=False)
        build(have)
        build(missing)
        self.assertNotIn(["pull", IMAGE], have.log)
        self.assertIn(["pull", IMAGE], missing.log)

    def test_tar_without_the_model_is_refused(self):
        with self.assertRaises(SystemExit):
            build(FakeDocker(tar=b""))

    def check_package(self, out):
        self.assertEqual(sorted(os.listdir(out)), sorted(["manifest.json", bld.IMAGE_TAR, bld.MODEL_TAR]))
        with open(os.path.join(out, "manifest.json"), encoding="utf-8") as f:
            m = json.load(f)
        self.assertEqual((m["model"], m["image"]), (MODEL, IMAGE))
        for rel, digest in m["files"].items():
            self.assertEqual(bld.ld.sha256_file(os.path.join(out, rel)), digest)
        self.assertEqual(set(m["files"]), {bld.IMAGE_TAR, bld.MODEL_TAR})


if __name__ == "__main__":
    unittest.main()
