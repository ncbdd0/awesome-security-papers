# Awesome Security Papers

[中文](README.md) | [English](README.en.md)

Awesome Security Papers is a paper discovery and analysis tool for security researchers, graduate students, and undergraduates. It brings together records from the IEEE Symposium on Security and Privacy (IEEE S&P), ACM Conference on Computer and Communications Security (ACM CCS), USENIX Security Symposium, and Network and Distributed System Security Symposium (NDSS). Readers can search papers, browse research topics, and explore publication patterns and collaborations among authors and institutions. The site is not an official conference database.

## Data overview

The figures below were checked against the current [`site/data/data.json`](site/data/data.json) and the annual paper-detail files. The base paper-table snapshot is dated **2026-12-04**; abstracts were supplemented and the site data generated on **2026-12-08**. Other supplementary sources may have been collected at different times. The 2026 data are a partial snapshot: coverage may vary across conferences and should not be treated as a complete year.

| Measure | Current records and scope |
| --- | --- |
| Papers and conferences | 8,049 papers from IEEE S&P, ACM CCS, USENIX Security, and NDSS |
| Publication years | 2016–2026; 2026 is a partial snapshot |
| Research topics | 26 topics in 7 groups; a paper can belong to multiple topics |
| Award-winning papers | 348 papers; award fields from the award table or primary paper table, excluding Honorable Mention |
| DOI | 4,116 records contain a DOI |
| Paper-specific official page | 3,925 records contain a paper-specific page, excluding general conference listing pages |
| Citation count | 7,193 records contain a count from OpenAlex or Semantic Scholar at collection time, including zero counts |
| Original-abstract flag | 8,045 records are marked as containing an original abstract; the flag does not guarantee completeness or accuracy |
| Overview figures | 5,059 papers have a figure, of which 396 are marked as independently reviewed and 4,663 await independent review |

DOI and paper-specific official-page fields are distinct and can overlap; their counts must not be added together. Because topics are multi-label, topic counts can sum to more than the number of papers. The abstract review lists currently flag 5 papers as missing an abstract or containing only a placeholder, and another 1 for checking; a flag is not a confirmed error. These lists use limited rules and do not establish that the remaining abstracts are error-free. A missing field means it is absent from the current record, not necessarily that the paper has no abstract, DOI, or dedicated page.

## Features

- **Home and topics**: Enter the paper library or browse the topic overview from the home page. Explore topic groups, keywords, and counts; individual topic pages show recommended papers, annual changes, conference distributions, award-winning and recent papers, and related topics.
- **Paper library**: Search titles, abstracts, and topics, or look up an exact paper ID or DOI. Filter by topic, conference, year range, award status, original-abstract flag, overview figure, or method tag; sort by relevance, year, citation count, or title. Results include authors, labels, and abstract snippets. Share a link containing the filters and page number, or export the current filtered results as BibTeX, RIS, or CSV.
- **Paper details**: Both a title and “View details” in the library open a standalone page on this site. A separate “Open paper” link points to the paper-specific page or DOI page when available. Details include the abstract, authors and available listed affiliations, overview figure and review status, related papers, and external links. BibTeX and the paper link can be copied. Related papers are precomputed by text similarity, with identifiable shared authors marked.
- **Annual trends**: View annual publication counts by conference, compare up to three topics, inspect the topic-by-year table, follow links to the library, or download annual totals as CSV. Snapshot years are identified.
- **Authors and collaborations**: Explore core co-authorship networks by topic or search for an author and expand their collaboration network. Author profiles show authorship statistics, topics, collaborators, papers, and available affiliation history. Institution profiles summarize papers, years, topics, authors, and partner institutions. The collaboration map shows inter-institutional co-authorship, country distributions, and regional insets; it displays a subset of institutions and edges.
- **Display preferences**: Switch between Chinese and English and between light and dark themes; preferences are saved in the browser. English covers navigation and some interface text, but is not a complete translation. Original paper titles, abstracts, and author names are not translated.

## Data sources and processing

Paper records, authors, and listed affiliations are based on an external D1 primary paper table and author-affiliation table. The build script combines these inputs with supplementary files in this repository to generate the site data. Annual detail files contain abstracts, authors, affiliations, source fields, and overview-figure information. Abstract additions and corrections use sources including the Security Knowledge Base (Top4), conference websites, OpenAlex, Semantic Scholar, and arXiv. Detail data retain source identifiers and, for some records, source links. On 2026-12-08, 388 abstracts were added or corrected: 320 were checked against conference paper pages and 15 against conference PDFs. The other 53 retain the sources recorded in the supplement and were not individually verified. The original primary tables are not included in this repository.

Topics are assigned by rules applied to titles and abstracts, with model-assisted classification for some records that do not match the rules; papers may have multiple topics. Method tags are identified by abstract rules and are intended as search aids. Related papers are precomputed using TF-IDF text similarity and require domain judgment. Authors are grouped by OpenAlex identity or normalized name, with co-authorship used to resolve some matching names. Institutions are grouped by ROR identifier where available, otherwise by cleaned names. The collaboration map uses ROR coordinates where available and illustrative locations within a country otherwise.

A paper-specific official page, DOI publisher page, general conference listing page, and DBLP or Google Scholar search entry serve different purposes. The detail page prioritizes the paper-specific page, then the DOI, and falls back to DBLP search when neither is available. A conference listing or search entry is not a paper-specific page.

Overview figures come from an existing collection of paper images and independent-review data. [`overview_manifest.json`](data_pipeline/overview_manifest.json) maps papers to images and review states. Inclusion does not mean that a figure has been reviewed: the detail page displays the review status and available figure and page numbers. The repository does not establish the licensing or redistribution permission for individual images; consult the paper and its publisher before use.

## Run locally

Python 3 and its standard library are sufficient to serve the generated site; rebuilding the data is not required:

```bash
python3 serve.py
```

Open [http://127.0.0.1:4176/](http://127.0.0.1:4176/) in a browser; stop the server with `Ctrl+C`. Use HTTP rather than opening an HTML file directly, because the pages load local JSON data.

`serve.py` listens on port 4176 on the local machine and sets `Content-Encoding: gzip` for `.json.gz` files. Some loaders can decompress the files themselves, but annual paper details are parsed directly as JSON by the browser. Other deployments must therefore serve precompressed JSON correctly, especially with the appropriate gzip response header for those files. Serving the existing site is separate from rebuilding the data, which requires the external inputs described below.

## Updating data and repository structure

| Path | Purpose |
| --- | --- |
| [`site/`](site/) | Multi-page static site, frontend scripts, styles, and tests |
| [`site/data/data.json`](site/data/data.json) | Generated paper index, metadata, topics, and topic groups |
| [`site/data/paper-details/`](site/data/paper-details/) | Annual abstract, author, affiliation, and overview-figure details |
| [`site/data/overview/`](site/data/overview/) | Included paper overview images |
| [`data_pipeline/build_data.py`](data_pipeline/build_data.py) | Builds site data and indexes from external tables and repository supplements |
| [`data_pipeline/abstract_fixes.json`](data_pipeline/abstract_fixes.json) | Abstract and title additions, corrections, and source records |
| [`data_pipeline/unclassified_assignments.json`](data_pipeline/unclassified_assignments.json) | Model-assisted topic assignments for papers unmatched by rules |
| [`data_pipeline/overview_manifest.json`](data_pipeline/overview_manifest.json) | Paper-to-figure mapping, figure and page numbers, and review status |
| [`data_pipeline/abstract_review/`](data_pipeline/abstract_review/) | Lists of missing and potentially problematic abstracts for review |
| [`data_pipeline/abstract_review/abstract_import_20261208.json`](data_pipeline/abstract_review/abstract_import_20261208.json) | Per-paper source, verification method, and pre-import records for the abstract supplement |
| [`data_pipeline/link_review/`](data_pipeline/link_review/) | Lists of missing DOI and paper-specific page fields, plus link corrections |
| [`data_pipeline/top4_kb/`](data_pipeline/top4_kb/), [`data_pipeline/openalex_works.json`](data_pipeline/openalex_works.json) | Security Knowledge Base snapshots and supplementary citation and author data |
| [`data_pipeline/overview_audit/`](data_pipeline/overview_audit/) | Overview-figure review worklists and helper scripts |

To rebuild, obtain the external D1 dataset with the directory structure and fields expected by the scripts, including the primary paper table, author-affiliation table, and award table. An annual-status file is also read when present. The `DATASET` paths in `build_data.py` and `build_geo_map.py` are currently hard-coded and must be adjusted for the environment, for example to `/path/to/dataset`. The map build also uses the world boundaries and ROR coordinate data in the repository. After preparing the inputs, run from the repository root:

```bash
python3 data_pipeline/build_data.py
python3 data_pipeline/build_geo_map.py
```

These commands overwrite corresponding generated files in `site/data/`; the map build depends on the generated paper data. The abstract, citation, ROR-coordinate, and review-PDF `fetch_*` / download scripts make network requests and write supplementary data or caches. `export_missing_abstracts.py` and `export_missing_links.py` rewrite their review CSV files. Inspect their inputs and outputs before running them; they are not read-only checks.

Run the existing data-model tests with:

```bash
node --test site/tests/data-model.test.js
```

## Limitations and responsible use

The data reflect the coverage of the snapshots and sources described above; they do not guarantee complete paper or metadata coverage. Abstracts may be missing, incomplete, or contain unrelated material, and topic and method labels can be wrong. Author disambiguation, author-to-affiliation mapping, and institution normalization can also be uncertain. A listed affiliation does not necessarily reflect an author's current position. Citation counts come from particular sources at collection time, are missing for some papers, and depend on publication age; direct comparisons across years can therefore be misleading.

When citing a paper or using its title, abstract, image, or links, consult the publisher, conference website, or original paper to verify metadata, provenance, and applicable terms of use.

## Citation, license, and contributions

The repository currently provides no project citation file, license file, or contribution guide, and no verifiable project URL or contact information. For project citation, reuse of repository content, or contributions, refer to information subsequently provided by the maintainers. The provenance and terms for papers and other third-party material should be checked separately.
