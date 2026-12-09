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
