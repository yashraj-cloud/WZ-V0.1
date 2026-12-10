# Contributing

Start with `npm ci`, `npm test`, `npm run lint`, and `npm run build`.
Use Node 22. Run `npm run setup` then `npm run demo` to inspect the product.

For behavior changes, add a test proving the externally visible result. Enforcement tests must assert whether the upstream was contacted. Do not weaken assertions to make a build pass.

Keep pull requests focused. Describe the problem, new behavior, and validation. Never commit credentials, databases, or private agent inputs. Disclose AI assistance where it materially contributed; maintainers remain responsible for reviewing the code.

Suggested starter contributions:
- Add a reproducible example using the Python client.
- Improve keyboard navigation with a browser regression test.
- Add a policy fixture demonstrating a real tool integration.

Discuss protocol additions and changes to enforcement semantics before implementing them. This preview intentionally supports fixed HTTP POST tools and flat primitive arguments.
