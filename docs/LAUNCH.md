# Release and adoption checklist

Publish a stable release only after native, browser, and Docker boundary checks pass. First ship a clearly labeled developer preview.

Before the announcement:
- Confirm clean installation on supported systems.
- Enable private vulnerability reporting in repository settings.
- Review dependency advisories and fix relevant findings.
- Attach the local demo video and measured test results.
- Tag the reviewed commit; include known limits in release notes.
- Create starter issues from CONTRIBUTING.md, each with an expected behavior and acceptance check.

Draft announcement:

> WorkerZero is an open-source local gateway that executes registered agent tools after checking permissions, call limits, redaction rules, and approvals. The included support-ticket demo runs without paid APIs. We are looking for developers willing to try installation and one real HTTP tool integration. The preview is intentionally small: one workspace, fixed HTTP tools, SQLite, and documented security boundaries.

After release, research currently active agent-development communities and integration maintainers. Read each community's posting rules before posting. Contact developers with a relevant workflow and a concrete example, not generic star requests. No messages or promotional posts are sent by these files.

Measure completed installations, successful integrations, repeat usage, reproducible bugs, and contributions. Stars are optional signals; never buy or fabricate engagement.
