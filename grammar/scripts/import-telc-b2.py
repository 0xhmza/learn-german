"""Render the indexed May 2025 PDF for the local exam workspace."""

import argparse
import hashlib
from pathlib import Path

import fitz


SOURCE_SHA256 = "2730a1a7d750be24d02c95faf212931319e34c60759d47f4a472e91367f28f29"
SOURCE_PAGES = 609
DEFAULT_PACK = Path(__file__).resolve().parents[2] / "private" / "telc-b2"


def render_source(source, pack):
    with source.open("rb") as file:
        digest = hashlib.file_digest(file, "sha256")
    if digest.hexdigest() != SOURCE_SHA256:
        raise ValueError("This PDF does not match the indexed May 2025 attachment.")

    with fitz.open(source) as document:
        if len(document) != SOURCE_PAGES:
            raise ValueError(f"Expected {SOURCE_PAGES} pages, found {len(document)}.")

        pages = pack / "pages"
        pages.mkdir(parents=True, exist_ok=True)
        for number, page in enumerate(document, start=1):
            destination = pages / f"{number}.webp"
            temporary = destination.with_suffix(".webp.tmp")
            pixmap = page.get_pixmap(matrix=fitz.Matrix(2.1, 2.1), alpha=False)
            pixmap.pil_save(temporary, format="WEBP", quality=86)
            temporary.replace(destination)
        return len(document)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Original 609-page PDF")
    parser.add_argument("--output", type=Path, default=DEFAULT_PACK, help="Local exam pack directory")
    args = parser.parse_args()
    print(f"Rendered {render_source(args.source, args.output)} pages to {args.output / 'pages'}")


if __name__ == "__main__":
    main()
