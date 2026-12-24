export const invoiceColumns = {
  SALES: {number:"Invoice number", party:"Customer", date:"Invoice date", value:"Value before tax", rateId:"Service entry ID", tax:"Invoice tax", withheld:"Deposited withholding", basis:"Evidence reference"},
  PURCHASE: {number:"Invoice number", party:"Supplier", date:"Invoice date", value:"Value before tax", tax:"Invoice tax", supplierId:"Supplier registration", withholdingCase:"Withholding case", inputTreatment:"Input treatment", eligible:"Eligible input", basis:"Evidence reference", reviewConfirmed:"Review confirmed", utilityBill:"Utility bill", capitalChapter:"Capital chapter", firstMonth:"First month", principal:"Capital tax", residualMonth:"Residual month"}
} as const;
