# Machine Shop Kit

An ERP for small machine shops and job shops, built on Odoo Community 19. Sold by Danube Automation (EverlastingCraftStudios LLC, Wyoming, USA). Version 0.1.0, early access, released 2026-12-25.

## What it does

- Part estimates: material with scrap, setup and run time per machine, outside processing, markup, quantity breaks
- Quotation from an estimate, and a job when the order is confirmed
- Printed job traveller with a QR code; workers start, pause and finish operations on a phone
- Actual cost against estimated cost, and profit per job
- Nightly backup and a tested restore command
- Skills and an MCP server (stdio, 13 tools) for Claude: install, set up machines and rates, estimate a part, morning report

## Good fit

A shop that makes parts to order, quotes in a spreadsheet today, and wants its data on its own computer.

## Not a good fit

Shops that need CAM or CNC connections, automatic cycle times, AS9100 or CMMC paperwork, bar-end stock, or ready accounting for their country. Odoo's own Metal Fabricator package is an alternative for companies on Odoo Enterprise.

## Price

- Trial: free for 14 days from installation, all features, no card and no registration
- License: 100 USD once per company, any number of users, 12 months of updates; the key does not expire
- Hosted by Danube Automation: from 39 USD a month plus the license; arranged by email
- When the trial ends, existing data and jobs keep working; only creating new estimates needs a key

## Requirements

Docker with Compose, 4 GB of memory, 10 GB of disk. Tested on Linux; Docker Desktop on Windows and macOS should work but has not been tested yet. Installation by an AI agent needs one that can run commands on the computer, such as Claude Code. Claude is optional.

## Install

1. Download https://danubeautomation.com/api/machine-shop/download (zip, redirects to the current version)
2. SHA-256 of version 0.1.0: `75c5fad3cdf640a3c3a226fdde20fa4af2d6877b2c47683c84b5010559a781e6`
3. Unpack, copy `.env.example` to `.env`, fill in the shop name, country, admin email and two passwords
4. Run `docker compose up -d --build` and open http://localhost:8069

The source of the module and all scripts is in the zip and can be read before running. `CLAUDE.md` and `.claude/skills/install-shop/SKILL.md` describe the installation for an agent.

## Safety

The MCP server runs inside the container and opens no network port. It has no tool for sending quotations, confirming orders, posting invoices or deleting records. By default the system can be opened only from the computer it runs on.

## Contact

hello@danubeautomation.com, or https://danubeautomation.com/machine-shop#contact

Odoo is a trademark of Odoo S.A. Claude is a trademark of Anthropic. The kit is independent and not endorsed by either.
