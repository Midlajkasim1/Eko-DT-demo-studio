"""The real command runner (a real child process, nothing installed): what it sends to a program's stdin must arrive byte for byte."""
import sys
import unittest

from local_ai.runner import subprocess_runner

ECHO = [sys.executable, "-I", "-c", "import sys; sys.stdout.buffer.write(sys.stdin.buffer.read())"]


class RunnerTests(unittest.TestCase):
    def test_stdin_keeps_plain_line_feeds(self):
        """Found on the first real WSL run: Python's text mode sent "set -eu\\r\\n" to sh on Windows, which sh rejects ("set: Illegal option -")."""
        script = "set -eu\necho hi\n"
        got = subprocess_runner(ECHO, stdin=script)
        self.assertEqual(got.returncode, 0)
        self.assertEqual(got.stdout, script)
        raw = subprocess_runner([sys.executable, "-I", "-c", "import sys; sys.stdout.write(repr(sys.stdin.buffer.read()))"], stdin=script)
        self.assertEqual(raw.stdout, repr(script.encode()))

    def test_output_is_text_with_unix_line_ends_and_non_ascii_survives(self):
        got = subprocess_runner([sys.executable, "-I", "-c", "import sys; sys.stdout.buffer.write('é\\r\\nx'.encode()); sys.stderr.buffer.write(b'e')"])
        self.assertEqual((got.stdout, got.stderr), ("é\nx", "e"))

    def test_no_stdin_is_fine_and_the_exit_code_is_returned(self):
        self.assertEqual(subprocess_runner([sys.executable, "-I", "-c", "raise SystemExit(7)"]).returncode, 7)


if __name__ == "__main__":
    unittest.main()
