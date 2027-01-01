type Device = Pick<Navigator, "userAgent" | "maxTouchPoints">;

/** An iPad asks for desktop pages by default and then calls itself a Mac, one with a touch screen. */
export const isIpad = ({ userAgent, maxTouchPoints }: Device) => /iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);

export const isIos = (device: Device) => isIpad(device) || /iPhone|iPod/.test(device.userAgent);
