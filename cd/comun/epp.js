// El modelo da una probabilidad de casco. En la zona dudosa no se acusa a nadie: queda como «no se distingue».
export const casco = w => (w.p_helmet == null ? 'unknown' : w.p_helmet >= 0.6 ? 'on' : w.p_helmet < 0.3 ? 'off' : 'unknown');
