import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const workflow = readFileSync(new URL("../.github/workflows/independent-tests-v4.yml", import.meta.url), "utf8");

test("offline Mushaf pack uses the PDF-backed KFGQPC source with a bounded renderer", () => {
  assert.match(workflow, /MushafAlMadinahVector\/MushafAlMadinahVector/);
  assert.match(workflow, /-eq 604/);
  assert.match(workflow, /pdftoppm -f 1 -l 1/);
  assert.match(workflow, /timeout 60s pdftoppm/);
  assert.match(workflow, /magick .* -background white -alpha remove -alpha off/);
  assert.match(workflow, /cwebp -quiet -q 95/);
  assert.match(workflow, /channels=.*identify/);
  assert.match(workflow, /\[\[ "\$channels" == "srgb" \]\]/);
});

test("offline Mushaf pack verifies numbered pages and publishes attribution and checksums", () => {
  assert.match(workflow, /name: safwa-mushaf-hafs39-604-pages/);
  assert.match(workflow, /find dist\/safwa-mushaf\/pages .* -name '\[0-9\]\[0-9\]\[0-9\]\.webp'.*-eq 604/);
  assert.match(workflow, /sha256sum \*\.webp > SHA256SUMS\.txt/);
  assert.match(workflow, /King Fahd Glorious Quran Printing Complex/);
  assert.match(workflow, /background":"opaque-white"/);
  assert.match(workflow, /if-no-files-found: error/);
  assert.match(workflow, /if: github\.event_name == 'push' && contains\(github\.event\.head_commit\.message, 'build-mushaf-pack'\)/);
  assert.match(workflow, /retention-days: 30/);
});
