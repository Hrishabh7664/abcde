# ADR-0025 Gaming room persistence in S1

Status: Accepted
Related: ADR-0005, ADR-0006, ADR-0015

One realtime instance owns live chess state. All durable mutations pass through web services and PostgreSQL transactions. College scope is explicit on rooms. Room members use leftAt tombstones and rejoin the same row. Private active codes are globally unique so code lookup is unambiguous. Live matches remain in memory; reconnect within 30 seconds restores the state. On prolonged disconnect the remaining player wins. A process restart abandons its unfinished matches when the service next starts, without awarding wins. Completion locks the match, checks its participants, and persists scores and stats atomically. Draws use 0.5 engine points and integer persisted score 0, with DRAW and draws counter preserving the outcome. Friendships store one ordered pair and query either side. Chess has no clock in S1 per the amended session scope.
The web runtime declares the existing socket.io-client dependency for live room UI. Redis and multiple realtime replicas require further operational work before horizontal scale.
