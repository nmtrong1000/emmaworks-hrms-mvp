---
id: adr-0017
status: accepted
date: 2026-12-08
---

# ADR 0017: Column encryption and a blind index in the API

## Context

BRD v1.5.6 and NFR-11 require the national ID number and the bank account number to be encrypted at column level; only HR and the employee see them. The database is Supabase PostgreSQL in Singapore (ADR 0003, ADR 0005), run by a third party; its backups and logs are out of our hands. Two employees must not have the same national ID number, so the API has to find a duplicate without storing the number in clear. The API runs on Lambda and reads its secrets from Parameter Store when it starts (HLD C2).

## Decision

- The API encrypts and decrypts; the database only stores the result. The key never leaves the API Function.
- One SecureString, `column-encryption-key` in Parameter Store, holds a random 32-byte master key, base64. The API reads it when it starts and derives two keys from it with HKDF-SHA256 (`node:crypto`), each with its own `info` label: one for encryption, one for the blind index. A key is used for one purpose only.
- Values are encrypted with AES-256-GCM, a random 12-byte IV for each value, and stored as `v1:<iv>:<tag>:<ciphertext>` in base64. `v1` names the key version, so a later key can be added without breaking stored values.
- The national ID number also gets a blind index: HMAC-SHA256 of the number with the second key, hex, in its own column with a unique index. The API checks for a duplicate before saving and turns the unique index error of a concurrent save into the same business error.
- Audit log entries hold these values masked to the last 4 digits, never encrypted or in clear.
- On a developer machine the master key comes from `.env`; automated tests use a fixed test key.

## Alternatives

- **`pgcrypto` in the database:** rejected. The key would travel in SQL to Supabase and could end up in statement logs; whoever reads the database and its logs could decrypt.
- **AWS KMS for each value:** rejected. A network call per value adds latency and cost for a few hundred values; a data key cached in the function gives the same protection as a key in Parameter Store.
- **Deterministic encryption (AES-SIV) in one column, used for reading and for the unique index:** rejected. `node:crypto` has no AES-SIV, so it needs a library, and the stored column shows which employees share a number.
- **A plain hash (SHA-256) as the blind index:** rejected. A national ID number has 12 digits with a fixed structure; anyone with the database could try every number in minutes. HMAC needs the key.
- **Two separate SecureStrings for the two keys:** rejected by the user. Both would sit in the same store with the same access, so separation gains little; HKDF keeps one key per purpose with one parameter to create and back up.

## Consequences

- The database cannot search, sort or filter by these numbers. Nothing in the BRD needs it.
- Losing the master key loses the numbers. The key is backed up outside AWS by the user when it is created (deploy runbook).
- Changing the key needs a script that decrypts with the old key and encrypts again with the new one, and recomputes the blind index.
- The bank account number has no blind index: two employees may share an account.
- A new sensitive column uses the same service and gets its own HKDF label if it needs a blind index.
