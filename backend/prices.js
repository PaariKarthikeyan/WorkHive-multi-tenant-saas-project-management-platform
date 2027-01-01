// INR per workspace, shared by quotes, upgrades and scheduled invoices.
const prices = {
  monthly: { free: 0, pro: 299, ultra: 499, enterprise: 999 },
  annual: { free: 0, pro: 2999, ultra: 5099, enterprise: 10099 },
  lifetime: { free: 0, pro: 4999, ultra: 14999, enterprise: 23999 }
};

function price(plan, cycle) {
  if (!Object.hasOwn(prices,cycle) || !Object.hasOwn(prices[cycle],plan)) {
    throw Object.assign(new Error('Invalid plan or billing cycle.'), {status:400});
  }
  return prices[cycle][plan];
}

module.exports = price;
