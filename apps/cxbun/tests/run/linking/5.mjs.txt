import * as c from "./c.cjs"; import {live,set} from "./c.cjs"; console.log(c, live); set(5); console.log(live,c.live,c.default.live)
