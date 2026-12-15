"""Run under Python 3 on Linux. No credentials or network required."""
import hashlib
import io
from pathlib import Path
import runpy
import tempfile
import unittest
import zipfile

deploy = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'scripts/beget-receiver.py'))['deploy']


class ReceiverTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.home = Path(tmp.name).resolve()
        self.calc = self.home / 'calc.eftsip.ru/public_html'
        self.site = self.home / 'mishin7t.beget.tech/public_html'
        self.calc.mkdir(parents=True)
        (self.site / 'api').mkdir(parents=True)

    def transfer(self, entries, scope='calculator', role='calc', mode='publish', checksum=None):
        stream = io.BytesIO()
        with zipfile.ZipFile(stream, 'w') as archive:
            for name in entries:
                archive.writestr(name, b'new')
        digest = checksum or hashlib.sha256(stream.getvalue()).hexdigest()
        stream.seek(0)
        deploy(self.home, role, f'{mode} {scope} {digest}', stream)

    def test_publish_and_check(self):
        self.transfer(['index.html', 'assets/main.js', 'build-info.json'])
        self.assertEqual((self.calc / 'assets/main.js').read_bytes(), b'new')
        self.transfer(['index.html'], 'site', 'web', 'check')
        self.assertFalse((self.site / 'index.html').exists())
        config = self.site / 'api/config.local.php'
        config.write_bytes(b'kept')
        self.transfer(['api.php'], 'api', 'web')
        self.assertEqual(config.read_bytes(), b'kept')

    def test_reject_unexpected_targets_before_writing(self):
        (self.calc / 'assets').symlink_to(self.site)
        for path in ['../bad.js', 'assets/link.js', 'injected.php', '.htaccess', '/outside.js']:
            with self.assertRaises(ValueError):
                self.transfer(['build-info.json', path])
        self.assertFalse((self.calc / 'build-info.json').exists())
        for name in ['config.local.php', 'mail.local.php']:
            with self.assertRaises(ValueError):
                self.transfer(['api.php', name], 'api', 'web')
        with self.assertRaises(ValueError):
            self.transfer(['api.php'], 'api', 'calc')
        with self.assertRaises(ValueError):
            self.transfer(['build-info.json'], checksum='0' * 64)


if __name__ == '__main__':
    unittest.main()
