import {fileURLToPath} from 'node:url'
export default {
 outputFileTracingRoot:fileURLToPath(new URL('../../',import.meta.url)),
  transpilePackages:['@campus/shared'],
  devIndicators:false,
  poweredByHeader:false,
  logging:{incomingRequests:false}
}
