# Project docs

Research notes, decision records and runbooks for the GTA VI Tracker. The app's own usage docs stay in the root `README.md`.

| Folder | What goes in it | File naming |
|--------|-----------------|-------------|
| `research/` | What we looked into, sources, findings, open questions. Can be messy and can go stale. | `YYYY-MM-DD-topic.md` |
| `decisions/` | One decision per file: context, options, choice, consequences. Don't rewrite an accepted decision; add a new one that supersedes it. | `NNNN-short-title.md` |
| `process/` | Step-by-step runbooks for things we do more than once, plus templates. | `topic.md` |

Templates: `process/decision-template.md`, `process/research-template.md`.

## Index

### Research
- [2026-12-08 Custom domain and DNS on Cloudflare](research/2026-12-08-custom-domain-dns.md)

### Decisions
- [0001 Serve the app on gta6.retro-jb.com via a Workers Custom Domain](decisions/0001-subdomain-workers-custom-domain.md) (accepted)
- [0002 No Terraform for this app for now](decisions/0002-no-terraform-for-now.md) (proposed)
- [0003 Deploy from GitHub Actions](decisions/0003-deploy-from-github-actions.md) (accepted)

### Process
- [Custom domain setup](process/custom-domain-setup.md)
- [GitHub Actions deploy](process/github-deploy.md)
