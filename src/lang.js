// Chinese for those whose browser asks for it, English for everyone else
export const ZH = typeof navigator == 'undefined' || /^zh/i.test(navigator.language || '');
export const tr = (zh, en) => ZH ? zh : en;
