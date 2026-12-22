/**
 * The business guidance an installation starts with, which Restore default on
 * System settings › AI › Business guidance puts back (2026-12-22). The seed
 * 202609120001 writes the same text and keeps a copy of its own, as a seed
 * imports nothing that changes; tests/logic/seeds.test.ts holds them equal.
 */
const SHIPPED: Readonly<Record<string, string>> = {
  'zh-CN': `## 入职
- 入职标准配置按部门和职位维护在 主数据 → 部门 → 入职配置，入职配备以它为准，这里不再重复列出。
- 先用库存，库存没有再提采购；入职前预留，入职当天分配。
- 分配席位后，记得在软件后台给新人开通账号。

## 更换还是维修
- 保修期内一律走厂商保修，不自费维修。
- 笔记本、台式机使用满 4 年，或过保后 12 个月内已维修 2 次以上，优先更换。
- 过保设备单次维修报价超过当前账面价值的 50%，建议报废并更换。
- 手机使用满 3 年更换；显示器用到坏为止。

## 采购与审批
- 采购单、报废单都要审批，提交时由负责人指定审批人，一般是 IT 资产经理。
- 软件先回收闲置和离职人员的席位，再考虑加购；订阅加购前先看续订日期，能在续订时一起调整就不单独加。
- 单价 1 万元以上的设备、年费 5 万元以上的订阅，采购单说明里写清理由和替代方案。

## 离职
- 最后工作日收回全部设备、配件和软件席位。
- 订阅账号要在对应软件的管理后台停用，系统只回收席位。
- 收回的设备先清除数据，再重新分配或报废。

## 命名习惯
- 设备名称用「地点代码-类型-序号」：上海总部为 SH，日本分公司为 JP；笔记本 LT、台式机 DT、显示器 MN、手机 PH，例如 SH-LT-001。`,
  'en-US': `## Onboarding
- The standard kits are kept by department and position in Master data → Departments → Onboarding kits; onboarding follows them, so they are not repeated here.
- Use stock first and raise a purchase only for what is missing; reserve before the first day, assign on it.
- After assigning a seat, open the new joiner's account in the software's own admin console.

## Replace or repair
- Under warranty, always use the vendor's warranty; never pay for the repair.
- Replace laptops and desktops after 4 years in use, or when out of warranty with 2 or more repairs in the last 12 months.
- Out of warranty, a single repair quote above 50% of the current book value means dispose and replace.
- Replace phones after 3 years; monitors are used until they fail.

## Purchasing and approval
- Purchase orders and disposals both need approval; the owner names the approver on submission, usually the IT Asset Manager.
- For software, reclaim idle seats and leavers' seats before buying more; before adding seats to a subscription, check its renewal date and adjust at renewal where possible.
- For a device over 1,500 or a subscription over 7,000 a year, the purchase order's description states the reason and the alternatives.

## Offboarding
- Take back every device, accessory and software seat on the last working day.
- Deactivate subscription accounts in each product's admin console; the register only reclaims the seat.
- Wipe returned devices before reassigning or disposing of them.

## Naming
- Device names are "site-type-number": SH for the Shanghai HQ, JP for the Japan office; LT laptop, DT desktop, MN monitor, PH phone, e.g. SH-LT-001.`,
};

/** The shipped guidance in `locale`, English for any other language. */
export const shippedGuidance = (locale: string): string =>
  SHIPPED[locale] ?? SHIPPED['en-US'] ?? '';
