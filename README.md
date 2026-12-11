# AgentCanvas

> **Generative UI governed by your design system.**  
> Turn natural-language prompts into Zod-validated React primitives, live W3C design tokens, and production-ready TSX—with zero unstyled HTML or runtime schema drift.

[https://img.shields.io/badge/Next.js-15-black?style=flat-square&logo=next.js]
[https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript&logoColor=white]
[https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white]
[https://img.shields.io/badge/Zod-Schema_Guardrails-3E67B1?style=flat-square]
[https://img.shields.io/badge/License-MIT-green?style=flat-square]

---

## Overview

Most AI UI generators output raw, inconsistent HTML or arbitrary Tailwind classes that break brand guidelines. Static component playgrounds like Storybook document primitives in isolation, but don't let teams stress-test full flows under real AI outputs.

**AgentCanvas** bridges that gap. It is an interactive 3-pane generative UI sandbox where natural-language prompts stream directly into **strictly typed, design-system-compliant React components**, backed by live CSS custom properties and automated accessibility checks.

> **Live Demo:** `[Add Vercel Deployment URL]`  
> **Figma Case Study:** `[Add Figma Link]`

---

## Key Features

- **Intent-to-UI Streaming Canvas:** Prompts stream into structural skeletons and progressively hydrate into interactive React components with zero layout shift (`< 800ms` time-to-first-component).
- **Zod Component Registry & Fallback Guardrails:** Every generated node is validated against a strict component allowlist and prop schema. Unregistered components or invalid props render an inline **Schema Warning Card** with one-click auto-repair instead of crashing the UI tree.
- **Live W3C Design Token Sandbox:** Mutate semantic color, radius, density, and typography tokens in real time across Light and Dark themes via CSS custom properties (`--ac-*`).
- **Automated WCAG 2.1 AA Contrast Guardrail:** Computes live relative luminance ratios for surface/primary pairings and flags accessibility failures immediately.
- **Agentic UX & Human-in-the-Loop Controls:**
  - Click-to-select any canvas node for targeted regeneration without wiping the screen.
  - Collapsible **"Why this UI?"** rationale drawer explaining component choices.
  - Linear version timeline to step through prompt iterations.
- **Production Export & Shareable State:** Copy formatted `.tsx` code, export Figma-ready `tokens.json` (W3C Design Tokens format) or `tokens.css`, and share sandbox snapshots via URL hash—no database required.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Next.js (App Router), React 19, TypeScript |
| **Styling & Tokens** | Tailwind CSS, CSS Custom Properties (`--ac-*`) |
| **Motion & Icons** | `motion/react` (Framer Motion), `lucide-react` |
| **AI & Validation** | Vercel AI SDK (`streamObject`), Zod |
| **Hosting** | Vercel (Serverless API Route for key protection) |

---

## Project Structure

```text
src/
├── app/
│   ├── api/generate/route.ts   # Server-side LLM structured streaming endpoint
│   ├── studio/page.tsx         # 3-pane IDE generative workspace
│   ├── registry/page.tsx       # Component registry & malformed AST simulator
│   └── tokens/page.tsx         # W3C token editor & WCAG contrast matrix
├── components/
│   ├── primitives/             # Registered design system components (Card, Button, DataTable...)
│   ├── studio/                 # Prompt rail, interactive canvas, AST/Code inspector
│   └── ui/                     # Command palette (⌘K), navbar, drawers
├── lib/
│   ├── schema/registry.ts      # Zod schemas & component allowlist
│   ├── tokens/contrast.ts      # WCAG 2.1 luminance & contrast ratio utilities
│   └── export/ast-to-tsx.ts    # Deterministic AST-to-TSX & W3C JSON serializer
└── styles/
    └── tokens.css              # Semantic light/dark CSS variables
