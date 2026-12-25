---
function: Device synchronization
---

```json
[
  {
    "key": "mdm.incomplete",
    "title": "An operator reviews a sync that exceeded a response or page limit",
    "expected": "The run shows which limit stopped it. Devices on unread pages are not marked as missing.",
    "requires": ["device"]
  },
  {
    "key": "mdm.connect",
    "title": "An administrator saves a management connection",
    "expected": "The saved platform is configured without disclosing its secret.",
    "permission": true
  },
  {
    "key": "mdm.test",
    "title": "An administrator tests connection details before saving",
    "expected": "The connection result is displayed without changing stored details.",
    "permission": true
  },
  {
    "key": "mdm.changeJamfServer",
    "title": "An administrator moves the Jamf Pro connection to a different server",
    "expected": "The original connection stays in place until the administrator supplies a client secret for the new HTTPS address.",
    "permission": true
  },
  {
    "key": "mdm.rejectPrivateJamf",
    "title": "An administrator checks whether a private Jamf Pro address is allowed",
    "expected": "Settings rejects the private address and directs the administrator to configure deviceSync.jamf in config.yml.",
    "permission": true
  },
  {
    "key": "mdm.onPremJamf",
    "title": "An operator syncs an on-premises Jamf Pro server configured in config.yml",
    "expected": "The scheduled sync shows the enrolled devices from the private Jamf Pro server.",
    "requires": ["device"]
  },
  {
    "key": "mdm.disconnect",
    "title": "An administrator disconnects a platform",
    "expected": "The connection is removed and previously synchronized records remain.",
    "permission": true
  },
  {
    "key": "mdm.intune",
    "title": "An operator imports a live Intune inventory",
    "expected": "The completed sync shows managed devices from the connected tenant.",
    "requires": ["device"]
  },
  {
    "key": "mdm.jamf",
    "title": "An operator imports a live Jamf Pro inventory",
    "expected": "The completed sync includes the enrolled Apple devices.",
    "requires": ["device"]
  },
  {
    "key": "mdm.match",
    "title": "An operator reconciles a serial number across systems",
    "expected": "An unambiguous serial match links the platform record and adds a history entry."
  },
  {
    "key": "mdm.review",
    "title": "An operator locates a device missing from the register",
    "expected": "The review shows the unmatched platform record and suggests a model."
  },
  {
    "key": "mdm.reviewActionsByRole",
    "title": "MDM review offers only what each role may do",
    "expected": "The IT Asset Manager and IT support see the actions their roles allow. A person who may only read devices sees the lists without any action. A Member-only person is told they have no access, with no buttons and no repeated failed requests.",
    "permission": true
  },
  {
    "key": "mdm.reviewLoadFailure",
    "title": "An operator opens MDM review while its lists cannot be loaded",
    "expected": "The page says the list could not be loaded and offers a retry instead of showing an empty list. The retry shows the records once they load."
  },
  {
    "key": "mdm.register",
    "title": "An operator registers an unmatched managed device",
    "expected": "The new device is linked to the platform record with the same serial number."
  },
  {
    "key": "mdm.registerLinkRetry",
    "title": "An operator registers a managed device whose link then fails",
    "expected": "The page says the device was created but not linked, gives the reason, and offers to link it again. Linking again completes the same device, and Register is not offered for that record meanwhile."
  },
  {
    "key": "mdm.link",
    "title": "An operator matches a managed device manually",
    "expected": "The selected register device appears as the linked device."
  },
  {
    "key": "mdm.unlink",
    "title": "An operator breaks an incorrect match",
    "expected": "The platform record stays unlinked after another sync. A user without device update access gets the same 403 response whether the record is missing, unlinked or linked, and an operator whose update access excludes the linked device is refused; in both cases the link stays unchanged.",
    "permission": true
  },
  {
    "key": "mdm.ignore",
    "title": "An operator excludes an unwanted platform record",
    "expected": "The record moves out of the unmatched queue."
  },
  {
    "key": "mdm.restore",
    "title": "An operator reopens an excluded platform record",
    "expected": "The platform record is considered for matching again."
  },
  {
    "key": "mdm.dismiss",
    "title": "An operator accepts the registered primary user",
    "expected": "The discrepancy appears among ignored differences with the decision details."
  },
  {
    "key": "mdm.reopen",
    "title": "An operator restores an ignored difference",
    "expected": "The difference is visible for review again."
  },
  {
    "key": "mdm.exempt",
    "title": "An operator exempts a register-only device from management",
    "expected": "The exemption removes the device from the unmanaged queue."
  },
  {
    "key": "mdm.unexempt",
    "title": "An operator withdraws a management exemption",
    "expected": "The device appears in the unmanaged list again."
  },
  {
    "key": "mdm.follow",
    "title": "An operator requests an MDM follow-up",
    "expected": "The resulting proposal covers the reader's own outstanding items.",
    "permission": true
  },
  {
    "key": "mdm.followCloseOnce",
    "title": "An operator settles the last item of an MDM follow-up that cannot close",
    "expected": "The follow-up tries to close once by itself, shows why it could not, and tries again only when the operator chooses Retry."
  },
  {
    "key": "mdm.supervise",
    "title": "A manager reviews another operator's MDM proposals",
    "expected": "The manager can read other people's open proposals while ordinary operators see only their own.",
    "permission": true
  },
  {
    "key": "mdm.resume",
    "title": "An operator resumes unresolved MDM work",
    "expected": "The remaining items return for review."
  },
  {
    "key": "mdm.rules",
    "title": "An administrator adjusts MDM review criteria",
    "expected": "The saved settings show the updated review threshold. Review periods outside 1–3650 days show inline errors and cannot be saved.",
    "permission": true
  }
]
```
