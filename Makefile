.PHONY: invariants invariants-selftest smoke typecheck lint test

invariants:
	pnpm check:invariants

invariants-selftest:
	pnpm check:invariants:selftest

smoke typecheck lint test:
	pnpm $@
