# „სხვა მომწოდებელი“ and presale accounts — design

Approved by the owner on 2026-12-01 (chat). Two independent features.

## 1. „სხვა მომწოდებელი“

**Why:** goods are sometimes bought once from someone who is not a regular supplier.

- Every store gets a supplier named „სხვა მომწოდებელი“ with `is_returns = true`, the existing flag
  that makes the „მიღება“ form list every product of the store.
- Created by the migration for existing stores and by `createStore` for new ones.
- Otherwise a normal supplier: its receipts count toward „გადასახდელი“ and it can be paid.

## 2. Presale account

**Why:** a presale agent works with a fixed set of ობიექტები, collects money during the day and
hands it over in the evening. The owner needs to see how much each agent is holding.

### Access

- New role `presale` (next to `super_admin`, `user`). A presale user is assigned stores like a
  regular user, plus a list of ობიექტები (`user_customers`) picked by the super admin.
- They see only those ობიექტები and the operations and orders that belong to them. An ობიექტი they
  create is added to their own list and records `customers.created_by_id`; other users see
  „დაამატა: <name>“ on it.
- Pages a presale user can open in a store: ობიექტები, ოპერაციები, შეკვეთები, პროდუქცია
  (list only, read-only), სალარო (own book only). Everything else is 404 and hidden from the menu.
  The overview page shows their stores without store-wide numbers.
- They may: create/edit their ობიექტები, comment and colour; create and edit operations, counts,
  returns; create, edit, complete and cancel orders. They may not: correct debts, archive or delete
  anything, touch products, stock, suppliers, wages.

### Cash

- Each presale user has one cash book per assigned store (`finance_accounts.owner_user_id`),
  created when the super admin saves the user.
- A payment on an operation goes to the book of the user who created the operation when that user is
  presale, otherwise to the store's default book as today.
- A presale user sees only their own book and may add manual entries to it.
- „შიდა გადარიცხვა“: an amount leaves the presale book (expense) and enters the store's default book
  (income) in one transaction, both rows of kind `transfer`. Refused when the amount is more than
  the presale book's balance. The presale user or any other store user can do it.
- On „სალარო“ other users see a breakdown: every book with its balance and the total.

### Approaches considered

1. **Own cash book per presale user (chosen).** Reuses the existing multi-book model; balances stay
   sums over rows; the main book's history is untouched.
2. One shared book with a "collected by" column. Rejected: every balance query would need a filter
   and the main balance would include money not yet handed over.
3. A separate store per presale user. Rejected: stock and ობიექტები would have to be duplicated.

### Not in scope

Per-product limits, presale commissions, deleting a transfer (cash entries can't be deleted).
