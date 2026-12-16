# Admin guide

Running the store day to day from the studio at `/admin`. For the store's look and texts, see
[customization-guide.md](customization-guide.md); for setting up the services, see
[deployment-guide.md](deployment-guide.md).

- [Getting in](#getting-in)
- [The overview](#the-overview)
- [Products](#products)
- [Stock](#stock)
- [Collections](#collections)
- [Orders](#orders)
- [Discounts](#discounts)
- [Customers, messages and media](#customers-messages-and-media)
- [Emails the store sends](#emails-the-store-sends)
- [The activity log](#the-activity-log)

## Getting in

The studio is for admins only; everyone else gets a "page not found" and the studio's APIs refuse
them.

- **The first admin** is the account whose email is `OWNER_EMAIL`. Sign up with that address and
  confirm it from the email (or sign in with Google using that address); on that sign-in the
  account becomes an admin.
- **If the confirmation email can't reach you yet** (Resend's sandbox only emails your own Resend
  address until you verify a domain): set `OWNER_SETUP_TOKEN` to a long random code, sign up with
  any address, open `/admin/setup` and enter the code. It works only while the store has no
  admin. Remove the variable afterwards; the overview reminds you.
- **More admins:** on the studio's **Team** page, enter the email of an existing account. It must
  have confirmed its email first. Removing someone takes effect on their next click. Nobody can
  remove themselves (so there is always an admin), and the `OWNER_EMAIL` account is not removable
  there: change `OWNER_EMAIL` first. Every addition and removal is in the activity log. From the
  command line: `npm run db:grant-admin -- person@example.com` with `DATABASE_URL` set to the
  store's database (`--revoke` to undo). Every admin can do everything.

## The overview

The first page of the studio. Until the store is ready it shows a **Get your store ready**
checklist (name and logo, contact email, collections, products and photos, services, a test
purchase); it disappears when everything is done. While the catalogue is empty it offers **Load
sample catalogue**, a few products to see the store filled; delete them before launch.

After that the overview shows orders waiting to ship, revenue (30 days and all time; the page
says what it counts), best sellers, low stock, open messages and recent activity.

## Products

**Products → New product.** A product needs a name; to put it on sale it also needs a
collection and its status set to **Active (on sale)**. **Draft** products are hidden from the
store; **Archived** ones keep their page (old links keep working) but can't be bought.

- **Options and variants.** Up to two options, for example Size and Colour. Every combination is a
  variant with its own price, SKU and stock. A product without options has one variant. Saved
  variants are never deleted, because orders refer to them; take one off sale instead.
- **Images.** JPEG, PNG, WebP or AVIF, 200–6000 px on each side, at most 4 MB. Images are
  re-encoded to WebP and stripped of metadata (camera details, location) on upload. Reorder them
  (the first is the main image), replace or remove one, and describe each one for screen readers
  and search engines.
- **Preview** shows a draft as the store would, before you publish it.
- **Search and sharing.** The URL is made from the name and locks once the product has been on
  sale, so links keep working. Optional search title and description; empty fields fall back to
  the name and description.
- **Feature on the homepage** puts the product in the home page's chosen-products section.
- A product that has **never been ordered** can be deleted for good; otherwise archive it.

**Bulk edits:** **Export CSV**, edit the file, then **Import CSV**. The import shows what will
change and checks every row like the editor does before anything is saved. See
[customization-guide.md](customization-guide.md#products-in-bulk-csv-export-and-import).

## Stock

Stock changes only through **Add** and **Remove**, each with a reason (a new batch, damaged, a
recount). Every change is logged with who made it, so the numbers stay explainable.

**Inventory** lists every variant with low-stock and out-of-stock filters, sales over the last
30 days, how many wait to be packed, and recent stock changes. The low-stock level is set in
**Settings**.

Paid orders take stock automatically. Cancelling an unshipped order puts it back; returned goods
from a shipped order are added back by hand here.

## Collections

Create, rename and reorder collections, give them a cover image and search-engine fields.
Deleting a collection moves its products to another one. A collection with nothing on sale stays
off the store's lists.

## Orders

**Orders** opens on **To ship**: paid orders waiting for you. Search by order number, email or
name; the other tabs show shipped, delivered, cancelled and refunded orders, or all of them.

An order page shows the lines, the amounts as charged, the shipping address and the full history.

| You want to | Do | What happens |
| --- | --- | --- |
| Send it | **Mark shipped**, optionally with carrier and tracking number | The customer sees the tracking on their order page and, if you leave the box ticked, gets an email |
| Correct the tracking | **Save tracking** on a shipped order | Optionally emails the new tracking |
| Confirm arrival | **Mark delivered** | The customer can now review the products |
| Cancel before shipping | **Cancel & refund**, with an optional reason | Refunded in full in Stripe, stock returned, customer emailed |
| Refund after shipping | **Refund** (for a return or a delivery problem), with a reason | Refunded in full in Stripe, customer emailed; add returned stock back in Inventory |
| Keep a note | **Add note** | Internal only, never shown to the customer |

**Partial refunds** are made in the Stripe dashboard; the store records them on the order through
Stripe's `charge.refunded` webhook. If Stripe is unreachable when you cancel or refund, the order
page says the refund has not been recorded and offers **Retry refund**.

A discount code used on a cancelled or refunded order gets that use back.

## Discounts

**Discounts → New discount code.** A percentage or a fixed amount, with an optional minimum order, start
and end dates, and a usage limit.

- Codes are checked and applied on the server; customers can't change the amount.
- **Usage limits are strict.** A code is held for a customer from the moment they start paying
  until the payment completes or 30 minutes pass, so two people can't both take its last use.
  The list shows these holds as "· N in checkout". Abandoned checkouts free their hold on their
  own.
- A limit counts uses across all customers; one customer can use a code on more than one order.

## Customers, messages and media

- **Customers:** every account with its orders, amount spent and last order.
- **Messages:** the contact form's inbox. **Mark handled** moves a message from **Open** to **Handled**
  (**Reopen** moves it back). Newsletter sign-ups have their own tab; copy them to your email
  tool.
- **Media:** every stored image and where it is used. The **Unused** filter shows images nothing
  uses any more, which can be deleted.

## Emails the store sends

From the store's name, in text and HTML:

- To customers: email confirmation and password reset, order confirmation, shipped (with
  tracking when given), tracking updates, cancellation or refund, back-in-stock alerts.
- To the store: a message for every paid order, sent to the contact email in **Settings** (can be
  turned off there).

Until you verify a domain in Resend, emails only reach your own Resend address; see
[deployment-guide.md](deployment-guide.md#after-the-first-deploy).

## The activity log

Every studio change is recorded with the admin who made it and when: products, stock, orders
(including refunds made in Stripe), discounts, settings and admin setup. Recent activity is on
the overview; each product and order page shows its own history.
