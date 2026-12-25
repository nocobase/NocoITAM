---
function: Software entitlements
---

```json
[
  {
    "key": "entitlements.keyRecovery",
    "title": "An operator replaces or clears an unreadable product key",
    "expected": "When the old master key is unavailable, revealing or copying a shared or seat key prompts the operator to have the server master key checked. The operator can clear the entry or save and reveal a replacement under a new master key."
  },
  {
    "key": "entitlements.lastSeat",
    "title": "Operators assign the last seat at the same time",
    "expected": "Only one active assignment appears, even when both operators choose the same person."
  },
  {
    "key": "entitlements.console",
    "title": "An operator opens an internal license console",
    "expected": "The console link keeps the internal hostname and port and uses HTTPS when the protocol was omitted."
  },
  {
    "key": "entitlements.visibleSeats",
    "title": "A reader checks assigned seats on a license",
    "expected": "The license opens and shows only readable seats and holders. Hidden accounts are omitted.",
    "permission": true
  },
  {
    "key": "entitlements.scopedSpend",
    "title": "An operator checks annual entitlement spending",
    "expected": "Annual spending reflects only visible receipts and entitlements and is hidden when purchase prices are unavailable.",
    "permission": true
  },
  {
    "key": "entitlements.spendThisYear",
    "title": "A license manager checks spending on software received this year",
    "expected": "The total includes the quantity times the unit price of entitlement receipts from January 1 at local midnight and excludes earlier receipts."
  },
  {
    "key": "entitlements.productKeyByGrant",
    "title": "Only a person holding View key reveals a product key",
    "expected": "IT support and the IT Asset Manager can reveal and copy an entitlement's product key. A person whose set reads entitlements without View key sees the entitlement with the key masked and no reveal control, and a direct key request is refused. Without read access to the product key field, lists, details, exports, and assistant results give no indication of whether a key exists.",
    "permission": true
  },
  {
    "key": "entitlements.productKeyPerRecord",
    "title": "IT support moves between entitlements after revealing a key",
    "expected": "Opening another entitlement or seat shows its key masked, even when both were open before or the first key is still loading. Revealing the key again asks the server again, and the application log names the person and the entitlement each time."
  },
  {
    "key": "entitlements.listByGrant",
    "title": "A reader filters and sorts software entitlements",
    "expected": "The list reflects filters and sorting on readable fields. Adding a masked product key or a cost field the reader cannot see leaves the same records, total, and order, even when used to break ties.",
    "permission": true
  },
  {
    "key": "entitlements.overAllocatedView",
    "title": "A license manager checks over-allocated entitlements",
    "expected": "The Over-allocated view and its count include only over-allocated entitlements the reader can access, even when the permission set hides compliance status.",
    "permission": true
  },
  {
    "key": "entitlements.deleteNeedsDelete",
    "title": "An IT Asset Manager deletes an unused entitlement",
    "expected": "The IT Asset Manager sees Delete on an unused entitlement and it leaves the list after confirming. IT support sees no Delete action and a direct delete request is refused with the entitlement still listed.",
    "permission": true
  },
  {
    "key": "entitlements.create",
    "title": "A license manager records a perpetual license",
    "expected": "The license shows its maintenance date separately from license expiration."
  },
  {
    "key": "entitlements.subscription",
    "title": "A license manager records a subscription",
    "expected": "The subscription shows the chosen billing terms and its seat limit. Until a currency is chosen beside the unit price, the form shows the system currency, and the subscription is saved in it. A chosen currency is saved instead. After the system currency changes, a new subscription starts in the new one."
  },
  {
    "key": "entitlements.edit",
    "title": "A license manager changes the subscription seat cap",
    "expected": "The subscription shows the revised cap."
  },
  {
    "key": "entitlements.assign",
    "title": "A license manager assigns a seat to a person",
    "expected": "The seat list names the holder once and duplicate allocation is refused."
  },
  {
    "key": "entitlements.device",
    "title": "A license manager allocates a per-device subscription",
    "expected": "The chosen device holds the seat and a person cannot take it instead."
  },
  {
    "key": "entitlements.key",
    "title": "An operator retrieves a seat's own key",
    "expected": "The key displayed for that seat matches the assigned key. A reader without access to the product key field sees no indication of whether the seat has a key.",
    "permission": true
  },
  {
    "key": "entitlements.reclaim",
    "title": "A license manager reclaims a seat",
    "expected": "The former allocation is removed from the active seats."
  },
  {
    "key": "entitlements.adjust",
    "title": "A license manager corrects the seat count",
    "expected": "The license shows the new total after a manual adjustment."
  },
  {
    "key": "entitlements.renew",
    "title": "A license manager checks an automatic renewal",
    "expected": "The next renewal advances by whole billing cycles while stopped subscriptions expire."
  },
  {
    "key": "entitlements.price",
    "title": "An operator compares subscription costs",
    "expected": "Annual cost reflects the billing cycle and applicable seat count. Readers without access to annual cost cannot see the amount.",
    "permission": true
  },
  {
    "key": "entitlements.updateKey",
    "title": "An operator updates an individual seat key",
    "expected": "Revealing the selected seat shows the replacement key. History distinguishes setting, replacing, and clearing a key without showing its value.",
    "permission": true
  },
  {
    "key": "entitlements.purchase",
    "title": "A license manager traces a purchase",
    "expected": "The purchase history identifies the source order for received seats and includes the unit price only for readers allowed to see it on the order line.",
    "permission": true
  },
  {
    "key": "entitlements.attachments",
    "title": "A license manager checks supporting files",
    "expected": "The entitlement lists its linked license file."
  },
  {
    "key": "entitlements.inlinePrice",
    "title": "An asset manager changes a subscription's unit price and currency in place",
    "expected": "After Save, the unit price shows the new amount in the new currency. A user without write access to the unit price or its currency sees no edit control beside it, and still edits the fields they may write.",
    "permission": true
  }
]
```
