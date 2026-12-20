import {fileURLToPath} from 'node:url'
export default {
 outputFileTracingRoot:fileURLToPath(new URL('../../',import.meta.url)),
  transpilePackages:['@guild/shared'],
  devIndicators:false,
  poweredByHeader:false,
  logging:{incomingRequests:false}
}
