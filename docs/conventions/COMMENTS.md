# Comments

Write a comment ONLY where a reader of the code would get it wrong without one: a surprising decision, an exception to the usual rule, or a constraint that a "cleaner" version would break. Say why, in one or two short English sentences, next to that code.

```ts
// Cookies, not localStorage: the ID token holds the email.
// Files first: if this fails, the rows stay and the next run tries again.
```

Everything else goes without a comment. In particular, do not write a comment that:

- Says what a function, class, field, route or component does, or repeats a business rule the code already shows.
- Makes up for unclear code. Rename or split the code instead.
- Points to another file: a doc, an ADR, a phase, an acceptance criterion, the BRD, the HLD or a source path. Write the fact itself, or leave it out.
- Records history or keeps code switched off. Git holds both.
- Heads a section, such as `// Helpers`.

Code copied from outside the repo keeps a link to where it came from.
