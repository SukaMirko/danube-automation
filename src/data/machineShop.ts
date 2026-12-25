import { site } from "./site";

export const kit = {
  name: "Machine Shop Kit",
  version: "0.1.0",
  released: "2026-12-25",
  price: 100,
  hostedPrice: 39,
  trialDays: 14,
  page: `${site.url}/machine-shop`,
  download: `${site.url}/api/machine-shop/download`,
  file: "/downloads/machine-shop-kit-0.1.0.zip",
  sha256: "75c5fad3cdf640a3c3a226fdde20fa4af2d6877b2c47683c84b5010559a781e6",
};

export const kitFaq = [
  { q: "How does the free trial work?", a: "Download the kit and install it. The 14 days start on the day you install, with every feature and no card. When the trial ends, your data, quotations and jobs keep working; only creating new estimates needs a license key." },
  { q: "How do I pay, and what do I get for $100?", a: `Write to ${site.email} during or after the trial with your company name. We send an invoice, and the license key by email once it is paid. It is a one-time price for one company, any number of users, with 12 months of updates. The key keeps working after that.` },
  { q: "Do I need Claude?", a: "No. The kit has instructions for installing by hand, and everything works in the browser. With Claude Code, Claude can install it, enter your machines and materials, and prepare estimates from a drawing. You need your own Claude subscription for that." },
  { q: "Can Claude send quotations or delete things?", a: "Not through this kit's connection. It can read, and it can create machines, materials, customers, estimates and draft quotations. There is no tool for sending, confirming, invoicing or deleting. A person does that in Odoo." },
  { q: "Where is my data?", a: "In a database on your own computer or server. When you use Claude, the text and numbers it reads for your question go to Anthropic. Without Claude, nothing leaves your computer." },
  { q: "Can you host it for us?", a: "Yes, as early access: from $39 a month on top of the license, with backups and updates. We set up each server ourselves, so write to us first." },
  { q: "What does it not do?", a: "It has no CAM or CNC connection, no automatic machining times, no bar-end stock, no quality certificates, and no accounting set-up for your country. If you need AS9100 paperwork or 50 people scheduled, choose a larger shop system." },
  { q: "Is it finished?", a: "It is version 0.1. We test every release from a clean installation, but it is new and you would be one of the first shops to use it. Try it next to your current way of working before you depend on it." },
];
