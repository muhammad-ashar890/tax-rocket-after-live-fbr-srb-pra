// Restaurant payments collected through a food delivery platform under /1313.
function restaurantPaymentTax(record) {
  const {deliveryPaymentDate: date, deliveryMethod, deliveryValue, settlementDate} = record;
  if (!date || !["digital","other"].includes(deliveryMethod) || !/^\d{1,15}(?:\.\d{1,2})?$/.test(deliveryValue || ""))
    return {error:"Enter the payment date, method and restaurant value excluding tax."};
  if (date < "2026-02-19" || (settlementDate && date > settlementDate))
    return {error:"Check the payment date against the notification and settlement dates."};
  const [whole, fraction = ""] = deliveryValue.split(".");
  const paisa = BigInt(whole) * 100n + BigInt(fraction.padEnd(2,"0"));
  const rate = deliveryMethod === "other" ? 16 : date < "2026-07-01" ? 5 : 8;
  return {rate, tax:(paisa * BigInt(rate) + 50n) / 100n};
}
module.exports = {restaurantPaymentTax};
