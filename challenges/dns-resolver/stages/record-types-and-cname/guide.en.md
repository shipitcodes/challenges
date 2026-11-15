## More than addresses

Your resolver already walks the hierarchy for `A` records. Now it handles the
other types the project promises (AAAA, CNAME, MX, NS, and TXT) and follows
**aliases**: a CNAME says that a name is another name's alias, and the resolver
must keep looking under the canonical name.

There are no new commands: `decode` learns four RDATA formats and `resolve`
accepts any of the six types and follows CNAMEs.

## Four new RDATA formats

From this stage on, `decode` and `resolve` print these types this way (until now
they were generic):

- **AAAA** (28): exactly 16 bytes, an IPv6 address
  ([RFC 3596](https://www.rfc-editor.org/rfc/rfc3596#section-2.2 "AAAA RDATA is a 128-bit IPv6 address")),
  in the canonical text of
  [RFC 5952](https://www.rfc-editor.org/rfc/rfc5952#section-4 "Canonical IPv6 text: lowercase, no leading zeros, the longest run of zero groups becomes ::"):
  eight 16-bit groups in lowercase hex without leading zeros, separated by `:`;
  the longest run of **two or more** zero groups becomes `::` (on a tie, the
  first one); a single zero group stays `0`.
- **CNAME** (5): a name, the alias target. It must fill RDLENGTH exactly.
- **MX** (15): a 16-bit preference and a name, the mail server, separated by a
  space: `10 mx1.example.com.`. At least 3 bytes, and the name must fill the rest.
- **TXT** (16): one or more _character-strings_, each one a length byte and that
  many bytes. Each prints in double quotes, separated by a space. Inside, `"` and
  `\` get a `\` in front; bytes from 0x20 to 0x7E (space included) print as they
  are; any other byte prints as `\` plus three decimal digits. An empty string is
  `""`. The strings must fill RDLENGTH exactly, and there must be at least one.

The names inside CNAME and MX may be compressed, like those of NS.

```text
v6.example.com. 300 IN AAAA 2001:db8::1
v6.example.com. 300 IN AAAA 2001:db8:0:1:1:1:1:1
v6.example.com. 300 IN AAAA 2001:db8::1:0:0:1
v6.example.com. 300 IN AAAA ::
example.com. 3600 IN MX 20 mx2.backup.example.net.
example.com. 300 IN TXT "part one" "part two"
example.com. 300 IN TXT "say \"hi\" \\ bye"
example.com. 300 IN TXT "caf\195\169\007" ""
www.example.com. 3600 IN CNAME web.example.com.
```

You may print AAAA with your standard library's
[IPv6 type](ref:ipv6-text "Your language's IPv6 address type prints the RFC 5952 form")
if you prefer: in Go, Rust, and Python it follows these rules for every address in
the tests, none of which is IPv4-mapped (like `::ffff:192.0.2.1`). Writing it
yourself is a good exercise too.

New errors: an AAAA whose RDATA is not 16 bytes, an MX too short to hold a name,
and a TXT string longer than what is left of the RDATA.

## Aliases

```text
www.example.com.  CNAME  web.example.com.
web.example.com.  A      203.0.113.80
```

Asking for `www.example.com A` means "give me the A records of whatever
`www.example.com` stands for". Rules
([RFC 1034 §3.6.2](https://www.rfc-editor.org/rfc/rfc1034#section-3.6.2 "A CNAME makes a name an alias; the resolver restarts the query under the canonical name")):

- In step 3 of the algorithm, if there are no records of the requested type for
  the current name but there is a CNAME with that owner, add the CNAME to the
  result, switch the current name to its target, and **look again in the same
  answer section**. A server often sends the whole chain in one reply.
- If the chain ends in that reply without records of the type:
  - with RCODE NXDOMAIN, the target does not exist: the result is `NXDOMAIN`, and
    you still print the CNAMEs you collected;
  - otherwise, **start over from the root** for the new name, usually in another
    zone.
- At most 8 CNAMEs per `resolve`; one more and the result is `SERVFAIL` (that is
  how a cycle ends). The 30-query limit still applies to the whole `resolve`.
- If the requested type is `CNAME`, do not follow it: the CNAME record is the
  answer.
- Records that are not part of the chain (other owners, other types) are ignored.

```mermaid
---
title: Classifying an answer with aliases
---
flowchart TD
  s[Usable answer for the current name] --> f{Records of the type for that name?}
  f -- yes --> done[NOERROR: chain plus those records]
  f -- no --> c{CNAME for that name?}
  c -- yes --> add[Add the CNAME, the current name becomes its target]
  add --> f
  c -- no --> m{Did you follow some CNAME in this answer?}
  m -- "yes, and RCODE is NXDOMAIN" --> nx[NXDOMAIN plus the chain]
  m -- "yes, NOERROR" --> root[Start over from the root with the new name]
  m -- no --> old[Same as stage 6: NXDOMAIN, referral, or NOERROR with no records]
```

## Output

The records print in the order of the chain, followed by the final ones:

```text
root 198.41.0.4
resolve www.example.com A
```

```text
;; www.example.com. IN A: NOERROR
www.example.com. 3600 IN CNAME cdn.example.net.
cdn.example.net. 60 IN A 203.0.113.20
```

In that scenario `ns1.example.com` answers only with the CNAME; your resolver
goes back to the root, finds `example.net.`, and asks `ns1.example.net` for
`cdn.example.net A`. If that name did not exist:

```text
;; old.example.com. IN A: NXDOMAIN
old.example.com. 3600 IN CNAME gone.example.net.
```

`SERVFAIL` still prints only the status line.

## How to approach it

1. In your RDATA decoder, add the four cases and keep the parsed target of each
   CNAME, as you did with NS.
2. Turn step 3 of your resolver into a small loop over the current name.
3. When a restart is needed, go back to the start of your loop with the root
   list and the new name, keeping the records you already collected, the CNAME
   counter, and the query counter.
4. Check that `example.com NS` still works: the `com.` server answers with a
   referral (NS in authority) and the authoritative server with the NS records in
   the answer section.

## Debugging

- `2001:db8:0:0:1::1` instead of `2001:db8::1:0:0:1`: on a tie, the first run
  wins.
- `2001:db8::1:1:1:1:1` for `2001:db8:0:1:1:1:1:1`: a single zero group is not
  compressed.
- The cross-zone test ends in `NOERROR` with only the CNAME: you have to start
  over from the root with the target.
- The CNAME cycle test hangs or exceeds the time limit: count CNAMEs and stop at 8.
- `resolve www.example.com CNAME` prints the target's A records: do not follow
  when the type is CNAME.
- A decoy address appears in the output: you took records that are not in the
  chain.

## Acceptance criteria

- AAAA addresses in RFC 5952 canonical text.
- MX records with preference and a compressed exchange.
- TXT strings are quoted and escaped.
- A CNAME record prints its compressed target.
- An AAAA record whose RDATA is not 16 bytes is rejected.
- A TXT string longer than the RDATA is rejected.
- An MX record too short to hold a name is rejected.
- Resolves an AAAA record.
- Resolves MX records.
- Resolves a TXT record.
- An NS lookup follows the referral and prints the authoritative NS records.
- Follows a CNAME whose target comes in the same response.
- A CNAME into another zone restarts the lookup at the root.
- Follows a two-hop chain across two zones.
- A CNAME to a name that does not exist prints the alias and NXDOMAIN.
- A CNAME cycle ends with SERVFAIL.
- Asking for CNAME returns the alias without following it.
- Records outside the chain or of another type are ignored.
