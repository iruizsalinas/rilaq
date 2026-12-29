import json
import subprocess
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import rilaq

models = [
    dict(name="ak-47", title="AK-47 Assault Rifle", category="rifle", version=1, bytes=24638964),
    dict(name="model-870", title="Model 870 Pump Shotgun", category="shotgun", version=2,
         bytes=4, sockets=["grip"]),
]


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.server.requests.append(self.path)
        self.send_response_only(200)
        if self.path == "/models.json":
            data = json.dumps(models).encode()
        elif self.path.startswith("/models/ak-47/"):
            self.send_header("Content-Length", "10")
            data = b"ab"
        else:
            data = self.server.data
        self.end_headers()
        self.wfile.write(data)


class RilaqTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = HTTPServer(("127.0.0.1", 0), Handler)
        cls.addClassCleanup(cls.server.server_close)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.addClassCleanup(cls.server.shutdown)

    def setUp(self):
        temp = tempfile.TemporaryDirectory(dir=".")
        self.addCleanup(temp.cleanup)
        self.cwd = Path(temp.name).resolve()
        self.requests = self.server.requests = []
        self.server.data = b"data"

    def cli(self, *args, error=False):
        code = (
            f"import sys; sys.path.insert(0, {str(Path(rilaq.__file__).parent)!r}); "
            f"import rilaq; rilaq.SITE = 'http://127.0.0.1:{self.server.server_port}'; rilaq.main()"
        )
        result = subprocess.run([sys.executable, "-c", code, *args], cwd=self.cwd,
                                capture_output=True, encoding="utf-8", timeout=5)
        self.assertEqual(result.returncode, 1 if error else 0, result.stderr)
        if error:
            self.assertEqual(result.stdout, "")
            self.assertRegex(result.stderr, r"^[^\n]+\n$")
            return result.stderr
        self.assertEqual(result.stderr, "")
        return result.stdout

    def test_offline(self):
        self.assertEqual(self.cli(), self.cli("--help"))
        self.assertEqual(self.cli("--version"), rilaq.__version__ + "\n")
        for args in [("list", "--all"), ("delete",), ("download",), ("download", "ak-47", "--out")]:
            self.cli(*args, error=True)
        self.assertEqual(self.requests, [])

    def test_list(self):
        self.assertEqual(self.cli("list"),
                         "ak-47      AK-47 Assault Rifle     rifle    24.6 MB\n"
                         "model-870  Model 870 Pump Shotgun  shotgun  0.0 MB\n")
        self.assertEqual(json.loads(self.cli("list", "PUMP", "--json")), [models[1]])

    def test_misspelling(self):
        error = self.cli("download", "model-870", "ak47", error=True)
        self.assertEqual(error, 'No model called "ak47". Did you mean ak-47?\n')
        self.assertEqual(self.requests, ["/models.json"])
        self.assertEqual(list(self.cwd.iterdir()), [])

    def test_download(self):
        folder = self.cwd / "my models"
        folder.mkdir()
        (folder / "ak-47.glb").write_bytes(b"mine")
        output = self.cli("download", "ak-47", "AK-47", "model-870", "--out", folder)
        self.assertEqual(output.count("ak-47.glb is already there"), 1)
        self.assertIn("https://rilaq.com/license", output)
        self.assertEqual((folder / "ak-47.glb").read_bytes(), b"mine")
        self.assertEqual((folder / "model-870.glb").read_bytes(), b"data")
        self.assertEqual(sorted(p.name for p in folder.iterdir()), ["ak-47.glb", "model-870.glb"])
        self.assertEqual(self.requests, ["/models.json", "/models/model-870/v2.glb"])

    def test_image(self):
        self.server.data = b"picture"
        self.cli("download", "model-870", "--image")
        self.assertEqual((self.cwd / "model-870.jpg").read_bytes(), b"picture")
        self.assertEqual(list(self.cwd.iterdir()), [self.cwd / "model-870.jpg"])
        self.assertEqual(self.requests[-1], "/models/model-870/v2.jpg")

    def test_broken_or_short(self):
        self.cli("download", "ak-47", error=True)
        self.assertEqual(list(self.cwd.iterdir()), [])
        self.server.data = b"ab"
        error = self.cli("download", "model-870", "--out", "models", error=True)
        self.assertIn("incomplete", error)
        self.assertEqual(list((self.cwd / "models").iterdir()), [])

    def test_truncated_image(self):
        error = self.cli("download", "ak-47", "--image", error=True)
        self.assertEqual(error, "The connection to rilaq.com failed.\n")
        self.assertEqual(list(self.cwd.iterdir()), [])
