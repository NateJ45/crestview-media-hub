# Security

This is the code for the Crestview Media Team hub, a small volunteer-run web app for a church
media team. Thank you for taking the time to look.

## Reporting a problem

Please report anything that could expose people's details, let someone sign in as someone
else, or change the rota without permission **privately**, not in a public issue:

- Use GitHub's private reporting: the **Security** tab of this repository, then
  **Report a vulnerability**.

Include what you found, how to reproduce it, and what you think the impact is. You'll get a
reply as soon as the maintainer can; this is volunteer time, so please allow a few days.

Please don't test against the live site in ways that could affect real people: no automated
scanning, no sign-up or sign-in form spam, and no attempts to read other people's data. A
local copy runs in fixture mode with placeholder data (see the README).

## What is in scope

The hub's own code in this repository: sign-in, roles and permissions, the signed links and
endpoints, and anything that could leak a person's contact details or away dates.

The church's main website and the Google Sheet the rota comes from are run separately and
are not covered here.
