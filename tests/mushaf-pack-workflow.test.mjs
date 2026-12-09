import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const workflow = readFileSync(new URL("../.github/workflows/independent-tests-v4.yml", import.meta.url), "utf8");

test("offline Mushaf pack uses the PDF-backed KFGQPC source and diagnostic renderer", () => {
  assert.match(workflow, /MushafAlMadinahVector\/MushafAlMadinahVector/);
  assert.match(workflow, /-eq 604/);
  assert.match(workflow, /pdftoppm -f 1 -l 1/);
  assert.match(workflow, /timeout 120s pdftoppm/);
  assert.match(workflow, /xargs -P 2 -I PAGE/);
  assert.doesNotMatch(workflow, /trap /);
  assert.match(workflow, /page=\$\(printf "%03d" PAGE\)/);
  assert.doesNotMatch(workflow, /printf "%03d" "\$1"/);
  assert.match(workflow, /PAGE_RENDER_OK=/);
  assert.match(workflow, /magick .* -background white -alpha remove -alpha off/);
  assert.match(workflow, /cwebp -q 95 -m 6/);
  assert.match(workflow, /Some ImageMagick\/WebP builds report opaque metadata inconsistently/);
  assert.doesNotMatch(workflow, /opaque=.*identify/);
  assert.doesNotMatch(workflow, /\[\[ "\$opaque" == "true" \]\]/);
});

test("offline Mushaf pack verifies numbered pages and publishes attribution and checksums", () => {
  assert.match(workflow, /name: safwa-mushaf-hafs39-604-pages/);
  assert.match(workflow, /find dist\/safwa-mushaf\/pages .* -name '\[0-9\]\[0-9\]\[0-9\]\.webp'.*-eq 604/);
  assert.match(workflow, /for page in \$\(seq -w 1 604\)/);
  assert.match(workflow, /sha256sum \*\.webp > SHA256SUMS\.txt/);
  assert.match(workflow, /King Fahd Glorious Quran Printing Complex/);
  assert.match(workflow, /background":"opaque-white"/);
  assert.match(workflow, /if-no-files-found: error/);
  assert.match(workflow, /if: github\.event_name == 'push' && contains\(github\.event\.head_commit\.message, 'build-mushaf-pack'\)/);
  assert.match(workflow, /retention-days: 30/);
});

// build-mushaf-pack retry after correcting the renderer metadata regression test; keep this marker for CI.
