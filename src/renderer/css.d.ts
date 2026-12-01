declare module '*.css'
declare module '*.svg' {
  const url: string
  export default url
}
declare module '*.png' {
  const url: string
  export default url
}
declare module '*.png?asset' {
  const src: string
  export default src
}
