# Quran library source and licensing review

## Intended edition

- Standard Madinah Mushaf, Hafs 'an Asim, 604 pages.
- Any image pack must be checked page-by-page against the text edition and metadata before release.
- Do not modify Quran text when using a verbatim licensed corpus.

## Text and metadata candidate: Tanzil

- Source: https://tanzil.net/
- License: Creative Commons Attribution 3.0 (CC BY 3.0), with Tanzil's additional terms.
- Verbatim redistribution is permitted; the text must not be changed.
- Any copy must retain the complete Tanzil copyright notice, clearly identify Tanzil as the source, and link to https://tanzil.net/ so users can follow updates.
- The source's page layout and metadata still need independent checks against the selected Madinah Mushaf images.

## Image source review

### SakinaDevGroup/mushaf-madani-cdn

- Repository: https://github.com/SakinaDevGroup/mushaf-madani-cdn
- README identifies the pages as KFGQPC V4, 604-page, 15-line Madani Mushaf, Hafs 'an Asim.
- README says the images were rendered by SakinaDevGroup for its Sakina app and identifies KFGQPC/QUL font and layout inputs.
- No LICENSE file or explicit redistribution license was found in the repository root during this review.
- **Decision: do not copy these page images into the صفوة الحفاظ repository or distribute a bundled copy until redistribution permission/terms are confirmed.** Their public availability through GitHub/jsDelivr is not itself a license.

### Miftah-Fentaw/Quran-Images

- Repository: https://github.com/Miftah-Fentaw/Quran-Images
- README says it contains 604 compact PNG pages (~32 MB) and 604 WebP pages (~180 MB), and declares MIT for the repository.
- The same README attributes the original high-resolution pages to GovarJabbar's Quran-PNG repository, which it says has no license file.
- **Decision: do not treat the repository-level MIT notice as sufficient proof that the underlying Quran-PNG page artwork may be redistributed.** Obtain permission or verify the rights chain before bundling.

## Release gate

Do not add a third-party image pack to the production website until:
1. The image publisher confirms redistribution rights or supplies explicit terms that permit bundling in this project.
2. The exact 604-page edition is identified and confirmed as Hafs 'an Asim, Madani 15-line layout.
3. All 604 images are checked for missing/duplicate pages and matched against the licensed text's page/ayah boundaries.
4. The relevant copyright and attribution notices are shipped with the assets.

## Current implementation status

- The hosted V4 runner can use a pre-downloaded local device library and blocks external-origin fetch requests once the exam screen is active.
- Page text and ayah-line maps are cached in IndexedDB during pre-exam preparation; page images remain in the engine's existing IndexedDB image store.
- This does not yet constitute a repository-bundled asset pack. Do not describe the library as bundled into the website until the release gate above is complete.

### KFGQPC official installer mirror (educational-use candidate)

- Repository: https://github.com/manaf/KFGQPC-Madinah-Mushaf
- The README identifies its installer as a mirror of the official King Fahd Complex computer-publication package, version 2.1, QPC V2, Hafs 'an Asim, with 604 page-specific fonts. It also includes 604 per-page JSON layout files derived from QUL.
- Its README states that KFGQPC data/fonts are free for Islamic, educational, and personal use, require attribution, and must not be modified; the data itself must not be sold commercially. The repository's MIT license explicitly applies only to its scripts and example code, not to the Mushaf data/fonts or QUL data.
- This is the strongest candidate found for the center's educational use, but those conditions are stated by the mirror maintainer, not a separate explicit EULA from KFGQPC. Before shipping the assets publicly, verify the official KFGQPC download page and preserve the exact attribution:
  - Madinah Mushaf fonts and Quran text © King Fahd Glorious Quran Printing Complex
  - مجمع الملك فهد لطباعة المصحف الشريف · https://qurancomplex.gov.sa/
  - Layout SQLite via QUL · https://qul.tarteel.ai/
- The renderer/asset conversion workflow has not been built, and no fonts, per-page JSON, or rendered images from this repository have been copied into صفوة الحفاظ.

### Official KFGQPC publication rights evidence

- Official Complex technical guide: https://qurancomplex.gov.sa/wp-content/uploads/isdarat/booklets/complextechguide.pdf (see the section “إتاحة نسخة رقمية من المصحف للاستخدام العام”, printed page 22 / PDF page 26).
- The guide identifies the official Madinah Mushaf digital copy in Hafs and Warsh and lists PDF, Illustrator, high-quality images, and TrueType font formats. It states that the digital copy may be used in personal and commercial/individual work, government and private institutions, paper publishing, desktop/media publishing, websites, and computer programs, inside and outside Saudi Arabia.
- Official KFGQPC product page: https://qurancomplex.gov.sa/mushaf-computer-publishing
- This establishes that the Complex's own digital Mushaf is intended for reuse in websites/software. It does **not** grant rights to third-party renderings, modified page artwork, or unrelated datasets. The implementation must obtain the page assets from the official Complex distribution (or a byte-identical mirror whose file provenance/checksums can be verified), keep the Quran content unchanged, and include KFGQPC attribution.
- The KFGQPC digital copy is therefore an acceptable rights path for صفوة الحفاظ; the remaining work is sourcing the exact official 604-page Hafs edition, verifying its files and page order, and packaging it with its attribution. Do not use the SakinaDevGroup or other third-party rendered images as a substitute for the official files without checking their provenance.

### Verified official-vector mirror inventory (candidate for conversion)

- Repository: https://github.com/MushafAlMadinahVector/MushafAlMadinahVector
- Its README states that the repository republishes KFGQPC official vector pages unchanged and identifies the edition as Hafs `Hafs39` (DM).
- Git tree inventory checked on 2026-12-09: exactly 604 files named `001___Hafs39__DM.ai` through `604___Hafs39__DM.ai`, total source size 768,981,578 bytes (about 733 MiB).
- The repository's LICENSE reproduces KFGQPC's published digital-use terms: free use/distribution for websites and computer programs, with the original Quran content unmodified and KFGQPC retained as rights holder.
- This is the best currently identified source for the exact 604-page artwork. It is a third-party mirror, not the official host; before using it for a public asset build, compare representative file hashes against the official Complex download if available. The 733 MiB vector source is too large to place directly in the application repository; convert to optimized page images and verify all 604 outputs before packaging.
- Attribution to ship beside any converted output:
  - `© King Fahd Glorious Quran Printing Complex (KFGQPC)`
  - `Source edition: Madinah Mushaf, Hafs 'an Asim, Hafs39 (DM), 604 pages.`
  - `Official source: https://dm.qurancomplex.gov.sa/`

### Offline asset-pack build

The feature branch CI includes an opt-in `build-mushaf-pack` step. A commit whose message contains that phrase triggers a build from the 604 KFGQPC Hafs39 vector pages, renders each page to 1400px WebP, verifies the page count, writes SHA-256 checksums and attribution, and uploads a 30-day GitHub Actions artifact named `safwa-mushaf-hafs39-604-pages`. The hosted V4 library screen can import the extracted `pages` folder into the local device's image store. No generated Quran assets are committed to the source repository.

**Rendering correction (2026-12-09):** The first generated WebP pack preserved transparent white page backgrounds. Some Android image viewers composited those transparent pixels against black, making the Quran text appear gray and unclear. The corrected pack composites every page onto opaque white, verifies all 604 files are RGB (no alpha channel), preserves the original 1400×2001 dimensions, and regenerates SHA-256 checksums. The CI workflow now performs this flattening before WebP encoding and fails if any output still has an alpha channel.

### Official KFGQPC digital edition — rights confirmed

- Official publication and download page: https://qurancomplex.gov.sa/mushaf-printing
- The Complex states that the complete digital Madinah Mushaf is released for free use in personal and individual work, government and private/nonprofit organizations, print production, desktop publishing, media, websites, and computer software, inside and outside Saudi Arabia.
- This explicitly covers educational websites and software such as صفوة الحفاظ. Preserve the Complex attribution and do not alter Quranic content.
- The official page also notes that commercial printing/import for sale is subject to separate Saudi regulations; this project only uses the digital pages in an educational center.
- The vector mirror is used as a page-split source for the official edition; its README identifies the files as the Complex's official vector pages. The pack workflow verifies exactly 604 numbered pages and generates checksums.


# Build validation note — 2026-12-09

The image pack was visually reviewed on an Android device by the project owner; all page images and Quran text were confirmed clear and readable. The first transparency-preserving output appeared dark in Android's image viewer, so the pack build now flattens every page onto opaque white and checks that the WebP output has no alpha channel. Regression tests were updated to match the corrected numbered-page validation and quality setting.

# Build pipeline rerun

The pack-build workflow now emits per-page success/failure markers and checks image opacity with ImageMagick's `%[opaque]` property rather than relying on a color-channel label. This rerun is intended to validate the full 604-page render and artifact upload from the corrected pipeline.

The parallel renderer passes each page number through an explicit xargs replacement token (`PAGE`); this avoids a missing positional parameter under `bash -u`. Rebuild the complete 604-page pack after this correction.
