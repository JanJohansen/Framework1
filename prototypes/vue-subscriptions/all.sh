# Runs the parts at the same time. They do not depend on each other. Takes up to a minute.
for part in rules forced quiet quiet quiet busy busy busy; do node --expose-gc trial.ts $part & done
wait
