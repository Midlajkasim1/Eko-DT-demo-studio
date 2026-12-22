"""Eko-DT's local AI: Ollama with qwen3:4b-instruct in a Docker container that Eko-DT itself manages, set up automatically on first launch (see docs/archive/local-ai-setup-plan.md).

Docker Desktop and a native Ollama are never used, not even as a fallback. Python standard library only: this runs before the backend's own dependencies exist.
"""
