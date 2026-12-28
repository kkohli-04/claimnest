# ClaimNest

A website where a company's employees claim work expenses, managers approve them, and admins pay them back.

## What each person does

| Role | Can do |
|---|---|
| Employee | Send a claim with a receipt, fix it if asked, see when it is paid |
| Manager | Everything above, plus approve, reject or send back their team's claims, and see team reports |
| Admin | Everything above for all teams, plus pay people, invite people, set team budgets |

Nobody can approve their own claim. A claim cannot be changed after it is approved.

## Put it online

1. Push this folder to a **private** GitHub repository and import it in Vercel.
2. In the Vercel project, open **Storage**, create a **Neon** Postgres database and connect it. This fills in `DATABASE_URL`.
3. Redeploy. The tables are created during the build.
4. Open the site straight away and set up the company. The first person to do this becomes the admin.

## Run it on a computer

Needs Node 22 or newer and a Postgres database.

```
npm install
# put DATABASE_URL in .env.local
node --env-file=.env.local scripts/migrate.mjs
npm run dev
```

`npm test` checks the permission, money and file rules.

## Good to know

- Change the product name in `lib/config.ts`. The company name is set on the website.
- The site does not move money. The admin pays from their own UPI app or bank, then records the reference number.
- It does not send emails. Admins share join and password links themselves.
- Receipts are kept in the database, so a database backup covers everything.
