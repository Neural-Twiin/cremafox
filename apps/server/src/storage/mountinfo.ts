export function isMount(path: string, info: string) {
  return info.split('\n').some(line =>
    line.split(' ')[4]?.replace(/\\([0-7]{3})/g, (_, octal) =>
      String.fromCharCode(parseInt(octal, 8))) === path)
}
