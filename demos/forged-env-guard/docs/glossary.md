# Shared Project Glossary: Offline Env Secret and Placeholder Leak Guard

Original external quotations (`EV-*`) are preserved verbatim even when their wording differs from canonical project terminology.

## Terminology

| Canonical Term | Definition | Aliases | Deprecated Terms | Context |
| --- | --- | --- | --- | --- |
| live secret | A high-entropy API key, token, or private key material that must never be committed or shared. | leaked token | bad string | global |
| placeholder token | An explicitly synthetic example value such as YOUR_API_KEY, example_token, or changeme allowed in template files. | dummy key | fake secret | global |
