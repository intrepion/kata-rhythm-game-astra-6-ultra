# Authored SPLITBEAT coverage

With Node 24:

```sh
npm ci --prefix tools/coverage --ignore-scripts --no-audit --no-fund
npm run coverage
```

The report instruments all five authored game modules. It runs the normal
unit suites and keyboard, pointer, practice and result flows through actual
app handlers with deterministic DOM, Canvas and Web Audio doubles.
This does not replace the existing build and browser smoke checks,
and is a report rather than a percentage gate.
