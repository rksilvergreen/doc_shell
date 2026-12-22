# Landscape for a multi-spec contract graph engine

Research as of 22 December 2026, based on web searches, not memory.

## The product idea

An engine with four parts:

1. **Broad analysis.** It reads dozens, hundreds or thousands of different specs: API descriptions, IDLs, languages and frameworks.
2. **A contract graph.** It builds a graph from each spec.
3. **User templates.** Users write templates that run over the graph to generate code.
4. **An agent-facing MCP.** Agents can call the engine when they see fit.

## Verdict

No existing product combines all four parts, and none reaches hundreds of specs. The parts exist separately:

- **Analysis tools** build graphs from code but do not generate from them.
- **Generators** produce code from one spec family, or a handful, through a model built only for generation.
- **Commercial SDK generators** are OpenAPI-centric, own their generators, and have mostly been acquired.
- **Agent-facing MCPs** exist on a few engines, but each lacks multi-spec analysis, an exposed graph or user templates.

The closest in shape is MetaEngine, a one-person project covering four formats with no user templates.

## Analysis tools

These build a graph or database from code. None generates code from specs.

| Tool | What it does | Licence and business model | Relation to the idea |
|---|---|---|---|
| [Kythe](https://github.com/kythe/kythe/releases) | Per-language indexers emit one cross-language graph for code search and navigation | Apache 2.0, Google, no revenue. Barely maintained since the team was [reportedly laid off](https://en.wikipedia.org/wiki/Project_Grok) in April 2024 | A graph across languages, for navigation only |
| Joern | Merges syntax, control flow and data dependencies into a code property graph, queried to find vulnerabilities | Apache 2.0, actively released | A graph built for security queries. Community MCP servers exist |
| Qwiet AI | Sold a security scanner built on the code property graph | [Acquired by Harness](https://www.harness.io/press-and-news/harness-strengthens-its-application-security-business-with-acquisition-of-qwiet-ai) in September 2025. Now the closed, paid Harness SAST and SCA | Shows the graph was monetised as security, not generation |
| Scope graphs and [Spoofax](https://spoofax.dev/spoofax-pie/) | A language-independent model of name resolution, plus TU Delft's language workbench | Apache 2.0, academic. Spoofax 3 is experimental and last released in July 2024 | Theory for name binding across languages. GitHub's industrial version, [stack graphs](https://github.com/github/stack-graphs/), was archived in September 2025 |
| [CodeQL](https://codeql.github.com/) | Builds a database from code and runs queries to find bugs | Closed engine, free for open-source code and research. Private code costs [$30 per active committer per month](https://github.com/security/advanced-security) | Analysis only |
| Glean | Meta's database of facts about code, with its own schema and query language | BSD, no revenue | Analysis only |
| [Sourcegraph](https://sourcegraph.com/pricing) | Code search and navigation across all of a company's repositories | Commercial, from $16K a year. Its SCIP index format is Apache 2.0 under [community governance](https://sourcegraph.com/blog/the-future-of-scip) | Has a [working agent-facing MCP](https://sourcegraph.com/changelog/mcp-ga) over a code index. No generation |
| OpenRewrite and Moderne | Parses code into a typed tree and applies recipes that rewrite it deterministically. Moderne runs recipes across thousands of repositories | Open core. The framework is Apache 2.0; newer language modules and many recipes are [source-available or proprietary](https://docs.openrewrite.org/licensing/openrewrite-licensing) | The closest analyser: typed model, deterministic transformation and an MCP that runs recipes. It rewrites existing code and does not generate from specs |

## Open-source generators

| Tool | What it does | Licence and business model | Relation to the idea |
|---|---|---|---|
| [OpenAPI Generator](https://openapi-generator.tech/docs/generators/) | Clients, server stubs, docs and schemas from OpenAPI through more than 150 generators | Apache 2.0, community-run, funded by [sponsorships](https://opencollective.com/openapi_generator) | [Overridable Mustache templates](https://openapi-generator.tech/docs/templating/), but one spec and a flattened model. Community MCP wrappers only |
| Swagger Codegen | Clients and server stubs from OpenAPI | Apache 2.0, SmartBear | One spec |
| Swagger Studio (formerly SwaggerHub) | Hosted API design platform with code generation through Swagger Codegen | Closed, paid per user, roughly [$23 to $59 a month](https://www.digitalapi.ai/blogs/swaggerhub-alternatives) per a third-party check | Its [MCP server](https://support.smartbear.com/swagger/docs/studio/ai-features-in-studio/swagger-mcp-server/) manages definitions, not generation from a graph |
| [protoc](https://protobuf.dev/reference/other/) | Parses `.proto` files and passes a schema description to plugin programs that emit code | BSD-style, Google, no revenue | A clean plugin model, for one spec |
| [Buf](https://buf.build/pricing) | Protobuf linting, breaking-change detection, generation and a hosted registry that serves SDKs | CLI is Apache 2.0. Registry is free for public repos, then $0.50 or $5 per type per month | One spec, sold as a registry |
| GraphQL Code Generator | Typed clients, resolvers and hooks from a GraphQL schema through 54+ plugins | MIT. [The Guild](https://the-guild.dev/) earns from its Hive platform | One spec |
| quicktype | Infers types from JSON, JSON Schema, TypeScript or GraphQL and generates them in about 20 languages | Apache 2.0, no paid tier found | A shared type model across inputs, for data types only |
| Smithy | AWS's interface definition language with generators for clients, servers and docs | Apache 2.0, AWS sells nothing around it | You write the spec in Smithy; it does not read other specs |
| TypeSpec | Microsoft's API description language, with emitters for OpenAPI, JSON Schema, Protobuf and, in preview, code | MIT, Microsoft-funded | Same limit as Smithy. Its [emitter framework](https://typespec.io/docs/extending-typespec/emitter-framework/) is experimental, and its [MCP repo](https://github.com/microsoft/typespec-mcp) was archived in August 2026 |
| Eclipse EMF, Acceleo, Xtend | A metamodelling framework and two template languages that generate text from its models | Eclipse Public License, no revenue. Xtend's maintainers [warn its maintenance is at risk](https://eclipse.dev/Xtext/xtend/releasenotes.html) | Model plus templates, but you must first build the model by hand |
| JetBrains MPS | A language workbench: define languages as structured models and write generators to target languages | [Apache 2.0](https://www.jetbrains.com/legal/docs/mps/license/), free, developed by JetBrains | Graph, typed generators and an experimental [MCP server](https://blog.jetbrains.com/mps/2026/07/mps-2026-1-released/). It does not read existing spec files |
| Modelina | Converts AsyncAPI, OpenAPI, JSON Schema, Avro, XSD and TypeScript into one model and generates in 12 languages | Open source, part of AsyncAPI | Multi-input shared model, no agent interface |
| [datamodel-code-generator](https://github.com/datamodel-code-generator/datamodel-code-generator) | Generates Python data models from 9 schema formats | MIT | User Jinja2 templates, Python output only |
| [Kubb](https://github.com/kubb-labs/kubb/) | Generates TypeScript from OpenAPI through plugins | Open source | Typed JSX and TypeScript templates, the nearest to typed user templates. One spec, and agents run its CLI |

## Commercial generators

| Product | What it does | Business model and status | Relation to the idea |
|---|---|---|---|
| [APIMatic](https://www.apimatic.io/pricing) | Converts [10+ API description formats](https://docs.apimatic.io/api-transformer/overview-transformer/) into its own format and generates SDKs in 7 languages plus a docs portal | Closed, from $300 a month per language | The broadest commercial input range, all API formats. Its MCP gives agents context about your API |
| Stainless | Generated SDKs, CLIs and MCP servers from OpenAPI | [Acquired by Anthropic](https://www.anthropic.com/news/anthropic-acquires-stainless) on 18 May 2026. Hosted products are being [wound down](https://techcrunch.com/2026/05/18/anthropic-has-acquired-the-dev-tools-startup-used-by-openai-google-and-cloudflare/) | One spec, vendor-owned generator |
| Speakeasy | SDKs, Terraform providers, CLIs and MCP servers from OpenAPI | Closed generator with a [free tier for one SDK](https://www.speakeasy.com/docs/sdks/create-client-sdks). Paid SDK pricing is no longer public; focus has moved to an [AGPL MCP gateway](https://github.com/speakeasy-api/gram) | Drives its generator from agents through [skills](https://www.speakeasy.com/docs/speakeasy-reference/skills), not MCP |
| Fern | SDKs in up to 10 languages and a docs site from OpenAPI, AsyncAPI, Protobuf or OpenRPC | [Acquired by Postman](https://blog.postman.com/postman-acquires-fern/) in January 2026. [Free plan and Enterprise by quote](https://site.buildwithfern.com/pricing). The open-source repo is [no longer maintained](https://github.com/fern-api/fern) | Four API formats, vendor-owned generators |
| liblab | SDKs, Terraform providers and hosted MCP servers from OpenAPI | [Acquired by Postman](https://blog.postman.com/postman-acquires-liblab/) in November 2025 and [folded into the Postman CLI](https://liblab.com/docs/postman/migrate-liblab-to-postman-cli) by 31 July 2026 | One spec |
| [MetaEdit+](https://www.metacase.com/store/purchase.html) | Workbench for defining a graphical modelling language and its generators | Closed, €250 per user per month for modelling | Model plus generators, built by hand for each domain |
| Sparx Enterprise Architect | UML and SysML modelling with an editable [Code Template Framework](https://sparxsystems.com/enterprise_architect_user_guide/17.0/modeling_domains/codetemplates.html) | Closed, [$245 to $750 per seat](https://sparxsystems.com/products/ea/shop/), perpetual | User templates over a model. MCP through a [Sparx Japan add-in](https://www.sparxsystems.jp/en/MCP/) and a paid Sparx product |

## Nearest candidates

| Candidate | Specs in | Shared graph | User templates | MCP agents call | Main gap |
|---|---|---|---|---|---|
| [MetaEngine](https://www.metaengine.eu/) | OpenAPI, GraphQL, Protobuf, SQL | Yes, one typed model | No, "zero templates" by design | Yes, 8 tools | Four inputs; a [spare-time project](https://www.metaengine.eu/license) with a closed engine |
| JetBrains MPS | Any language you define in it | Yes | Yes, typed generators | Yes, experimental | Does not read existing spec files |
| Kubb | OpenAPI | Internal model | Yes, typed JSX and TypeScript | No, CLI | One spec, TypeScript output only |
| datamodel-code-generator | 9 schema formats | Internal model | Yes, Jinja2 | No | Python data models only |
| OpenAPI Generator | OpenAPI | Flattened model | Mustache overrides | Community wrappers only | One spec |

Two small projects also put multi-spec generation behind an MCP. [Spikard](https://github.com/Goldziher/spikard) is experimental and generates handlers for its own web framework. [MCP Spec Architect](https://github.com/kanishka-namdeo/spec-architect) generates types and route scaffolds from five formats.

## Where the gaps are

- **Breadth.** The widest generator inputs are about ten formats, all API or data-schema descriptions. None takes a language or framework such as Java, Dart or React as input to generation.
- **Analysis goes wider but shallower.** Tree-sitter grammars cover [426 languages](https://docs.tree-sitter-language-pack.xberg.io/languages/), syntax only. Semgrep's generic syntax tree covers [35+](https://docs.semgrep.dev/supported-languages). Full semantic analysers reach roughly 10 to 35 languages after years of funded work.
- **The graph.** Each generator reduces the spec to a model built for generation. None documents layers, provenance back to the source text, or write-back.
- **Templates.** Commercial vendors own their generators. User templates exist in open-source tools, mostly untyped (Mustache, Jinja2); Kubb and MPS are the typed exceptions.
- **The MCP.** Almost every vendor now generates an MCP server for the customer's API. That is different from an MCP that lets an agent call the generator.

## Market signals

- **Consolidation.** The venture-backed OpenAPI SDK generators were absorbed within 13 months: liblab and Fern by Postman, Stainless by Anthropic. Qwiet AI went to Harness.
- **Prices paid.** Stainless reportedly sold for [more than $300 million](https://www.forbes.com/sites/janakirammsv/2026/05/19/anthropic-buys-the-sdk-pipeline-openai-and-gemini-depend-on/), about double its $150 million valuation of December 2024, after raising about $35 million. Fern's price was [not disclosed](https://www.finsmes.com/2026/01/postman-acquires-fern.html); it had raised $22.3 million and had 25 staff and more than 200 customers.
- **Direction.** The acquirers and survivors moved towards connecting agents to APIs, not towards broader spec coverage.
- **No direct evidence.** No company sells a general multi-spec engine, so the market neither confirms nor rules out demand for one.

## Open questions

- **Agent interface.** Moderne says agents ["don't call them consistently"](https://docs.moderne.io/user-documentation/agent-tools/mcp/overview/) about its MCP tools. Nx [removed most of its MCP tools](https://nx.dev/blog/why-we-deleted-most-of-our-mcp-tools) in favour of skills and its CLI, and Speakeasy uses skills. Whether the engine should expose an MCP, skills over a CLI, or both is undecided.
- **Realistic breadth.** Nobody has passed about ten formats for generation or about 35 languages for semantic analysis. How far a layered analysis standard can go beyond that is untested.
- **Demand.** Whether buyers want a general engine, as opposed to SDKs for one API format, is unknown.

## Limits of this research

- Absence cannot be proven. Small, new or internal tools may not appear in search.
- Prices attributed to third-party pages were not checked on the vendors' own sites.
- The liblab and Qwiet AI acquisition prices were not researched.