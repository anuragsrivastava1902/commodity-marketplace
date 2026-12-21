// How many digits a number has after the decimal point. Works with numbers such as 4.5, 0.1235
// and 1e-7 (which JavaScript writes with an exponent). Used to refuse "too many decimals"
// without float rounding tricks.
export function decimalPlaces(value: number): number {
  const text = String(Math.abs(value));
  const exponent = /e-(\d+)$/.exec(text);
  const mantissa = exponent ? text.slice(0, exponent.index) : text;
  const afterPoint = mantissa.includes('.') ? mantissa.split('.')[1].length : 0;
  return afterPoint + (exponent ? Number(exponent[1]) : 0);
}
