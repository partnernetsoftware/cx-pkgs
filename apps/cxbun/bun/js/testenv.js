// bun:test, the environment of a test file: `--environment`, `[test] environment`, and the comments
// `@vitest-environment NAME`, `@jest-environment NAME` with their `-options JSON`. NAME is "node" (no DOM), "jsdom" or
// "happy-dom"; the package is found from the test file, a window of it is opened and its names are put on globalThis.
// Follows src/runtime/test_runner/environment.rs (which file gets which environment, when it is entered and left) and
// src/js/internal/test/environment.ts with saved_properties.ts (the window and the names) of Bun.
//
// Gives { ofFile(path, project, flags), find(text), isEnvironmentGlobal(key) }. ofFile gives the environment of one file:
//   .load(again, preloads)  before the file is read; `again` for a further run of --rerun-each; `preloads` runs the
//                           preloads that have not run yet (or is undefined). What it throws fails the file.
//   .teardown()             after the last run of the file; what goes wrong is told as an error between the tests
// flags: { isolate, sharesGlobal }: --isolate gives every file a window of its own, --isolate=modules also keeps the
// names on globalThis as accessors that forward to the window of the file that runs.
//
// A test file can patch the built-in objects before this code runs again, so what is used of them is taken here once,
// the tables are objects without a prototype, and loops go by index.
const T = N.T;
const O = Object, R = Reflect;
const defineProperty = O.defineProperty, getOwnPropertyDescriptor = O.getOwnPropertyDescriptor, getOwnPropertyNames = O.getOwnPropertyNames;
const getOwnPropertySymbols = O.getOwnPropertySymbols, getPrototypeOf = O.getPrototypeOf, isExtensible = O.isExtensible, create = O.create;
const ObjectPrototype = O.prototype, ownKeys = R.ownKeys, apply = R.apply;
const captureStackTrace = Error.captureStackTrace, ErrorC = Error, TypeErrorC = TypeError, StringC = String, parseJSON = JSON.parse;
const MapC = Map, mapGet = Map.prototype.get, mapSet = Map.prototype.set, mapHas = Map.prototype.has, mapDelete = Map.prototype.delete, mapClear = Map.prototype.clear, mapForEach = Map.prototype.forEach;
const WeakMapC = WeakMap, weakGet = WeakMap.prototype.get, weakSet = WeakMap.prototype.set;
const PromiseC = Promise, then = Promise.prototype.then;
const bind = Function.prototype.bind, ordinaryHasInstance = Function.prototype[Symbol.hasInstance];
const hasInstance = Symbol.hasInstance;
const charCodeAt = StringC.prototype.charCodeAt, indexOf = StringC.prototype.indexOf, startsWith = StringC.prototype.startsWith, slice = StringC.prototype.slice, endsWith = StringC.prototype.endsWith, replace = StringC.prototype.replace;
const push = (a, v) => { a[a.length] = v; };
const table = () => create(null);
const clear = t => { for (const k in t) delete t[k]; };
const isObject = v => v !== null && (typeof v === "object" || typeof v === "function");

// ---- the comments of a file
const isSpace = c => c === 32 || c >= 9 && c <= 13 || c === 0xa0 || c === 0xfeff || c === 0x1680 || c >= 0x2000 && c <= 0x200a || c === 0x2028 || c === 0x2029 || c === 0x202f || c === 0x205f || c === 0x3000;
const LINE_ENDS = ["\n", "\r", "\u2028", "\u2029"];
const endOfLine = (s, i) => { let end = s.length; for (let k = 0; k < 4; k++) { const p = apply(indexOf, s, [LINE_ENDS[k], i]); if (p >= 0 && p < end) end = p; } return end; };
const isNamePart = c => c >= 48 && c <= 57 || c >= 65 && c <= 90 || c >= 97 && c <= 122 || c === 95 || c === 45;
const endOfRun = (s, i, is) => { const n = s.length; while (i < n && is(apply(charCodeAt, s, [i]))) i++; return i; };
// the end of the comment a file starts with, as jest-docblock finds it
const endOfLeadingDocblock = s => {
  const start = endOfRun(s, 0, isSpace);
  if (!apply(startsWith, s, ["/*", start])) return 0;
  const at = apply(indexOf, s, ["*/", start + 2]);
  return at < 0 ? 0 : at;
};
// As Vitest, the first `@vitest-environment NAME` and the first `@vitest-environment-options TEXT` anywhere in the text;
// `@jest-` ones count only inside the comment the file starts with, as in Jest.
const ENVIRONMENT = "-environment", OPTIONS = "-options";
function find(s) {
  const docEnd = endOfLeadingDocblock(s);
  let environment, options, at = 0;
  for (;;) {
    const p = apply(indexOf, s, [ENVIRONMENT, at]);
    if (p < 0) break;
    at = p + ENVIRONMENT.length;
    if (!(p >= 7 && apply(startsWith, s, ["@vitest", p - 7])) && !(p >= 5 && apply(startsWith, s, ["@jest", p - 5]) && at < docEnd)) continue;
    const isOptions = apply(startsWith, s, [OPTIONS, at]);
    if ((isOptions ? options : environment) !== undefined) continue;
    const spaces = isOptions ? at + OPTIONS.length : at;
    const start = endOfRun(s, spaces, isSpace);
    if (start === spaces) continue;
    if (isOptions) {
      const line = apply(slice, s, [start, endOfLine(s, start)]);
      if (line !== "") options = apply(endsWith, line, ["*/"]) ? apply(slice, line, [0, line.length - 2]) : line;
    } else {
      let end = endOfRun(s, start, isNamePart);
      while (end > start && apply(charCodeAt, s, [end - 1]) === 45) end--;
      if (end > start) environment = apply(slice, s, [start, end]);
    }
    if (environment !== undefined && options !== undefined) break;
  }
  return { environment, options };
}
const isSupported = name => name === "node" || name === "jsdom" || name === "happy-dom";

// ---- the names of a window
// Always taken from the window, also when globalThis has them.
const KEYS = [
  "DOMException", "EventTarget", "NamedNodeMap", "Node", "Attr", "Element", "DocumentFragment", "DOMImplementation",
  "Document", "XMLDocument", "CharacterData", "Text", "CDATASection", "ProcessingInstruction", "Comment",
  "DocumentType", "NodeList", "RadioNodeList", "HTMLCollection", "HTMLOptionsCollection", "DOMStringMap",
  "DOMTokenList", "StyleSheetList", "HTMLElement", "HTMLHeadElement", "HTMLTitleElement", "HTMLBaseElement",
  "HTMLLinkElement", "HTMLMetaElement", "HTMLStyleElement", "HTMLBodyElement", "HTMLHeadingElement",
  "HTMLParagraphElement", "HTMLHRElement", "HTMLPreElement", "HTMLUListElement", "HTMLOListElement", "HTMLLIElement",
  "HTMLMenuElement", "HTMLDListElement", "HTMLDivElement", "HTMLAnchorElement", "HTMLAreaElement", "HTMLBRElement",
  "HTMLButtonElement", "HTMLCanvasElement", "HTMLDataElement", "HTMLDataListElement", "HTMLDetailsElement",
  "HTMLDialogElement", "HTMLDirectoryElement", "HTMLFieldSetElement", "HTMLFontElement", "HTMLFormElement",
  "HTMLHtmlElement", "HTMLImageElement", "HTMLInputElement", "HTMLLabelElement", "HTMLLegendElement",
  "HTMLMapElement", "HTMLMarqueeElement", "HTMLMediaElement", "HTMLMeterElement", "HTMLModElement",
  "HTMLOptGroupElement", "HTMLOptionElement", "HTMLOutputElement", "HTMLPictureElement", "HTMLProgressElement",
  "HTMLQuoteElement", "HTMLScriptElement", "HTMLSelectElement", "HTMLSlotElement", "HTMLSourceElement",
  "HTMLSpanElement", "HTMLTableCaptionElement", "HTMLTableCellElement", "HTMLTableColElement", "HTMLTableElement",
  "HTMLTimeElement", "HTMLTableRowElement", "HTMLTableSectionElement", "HTMLTemplateElement", "HTMLTextAreaElement",
  "HTMLUnknownElement", "HTMLFrameElement", "HTMLFrameSetElement", "HTMLIFrameElement", "HTMLEmbedElement",
  "HTMLObjectElement", "HTMLParamElement", "HTMLVideoElement", "HTMLAudioElement", "HTMLTrackElement",
  "HTMLFormControlsCollection", "SVGElement", "SVGGraphicsElement", "SVGSVGElement", "SVGTitleElement",
  "SVGAnimatedString", "SVGNumber", "SVGStringList", "Event", "CloseEvent", "CustomEvent", "MessageEvent",
  "ErrorEvent", "HashChangeEvent", "PopStateEvent", "StorageEvent", "ProgressEvent", "PageTransitionEvent",
  "SubmitEvent", "UIEvent", "FocusEvent", "InputEvent", "MouseEvent", "KeyboardEvent", "TouchEvent",
  "CompositionEvent", "WheelEvent", "BarProp", "External", "Location", "History", "Screen", "Crypto", "Performance",
  "Navigator", "PluginArray", "MimeTypeArray", "Plugin", "MimeType", "FileReader", "FormData", "Blob", "File",
  "FileList", "ValidityState", "DOMParser", "XMLSerializer", "XMLHttpRequestEventTarget", "XMLHttpRequestUpload",
  "XMLHttpRequest", "WebSocket", "NodeFilter", "NodeIterator", "TreeWalker", "AbstractRange", "Range", "StaticRange",
  "Selection", "Storage", "CustomElementRegistry", "ShadowRoot", "MutationObserver", "MutationRecord", "Uint8Array",
  "Uint16Array", "Uint32Array", "Uint8ClampedArray", "Int8Array", "Int16Array", "Int32Array", "Float32Array",
  "Float64Array", "ArrayBuffer", "DOMRectReadOnly", "DOMRect", "Image", "Audio", "Option", "CSS",
  "addEventListener", "alert", "blur", "cancelAnimationFrame", "close", "confirm", "createPopup", "dispatchEvent",
  "document", "focus", "frames", "getComputedStyle", "history", "innerHeight", "innerWidth", "length", "localStorage",
  "location", "matchMedia", "moveBy", "moveTo", "name", "navigator", "open", "outerHeight", "outerWidth",
  "pageXOffset", "pageYOffset", "parent", "postMessage", "print", "prompt", "removeEventListener",
  "requestAnimationFrame", "resizeBy", "resizeTo", "screen", "screenLeft", "screenTop", "screenX", "screenY",
  "scroll", "scrollBy", "scrollLeft", "scrollTo", "scrollTop", "scrollX", "scrollY", "self", "sessionStorage", "stop",
  "top", "Window", "window",
];
const SELF_KEYS = ["window", "self", "top", "parent"];
const HAPPY_DOM_KEYS = ["Request", "Response", "MessagePort", "fetch", "Headers", "AbortController", "AbortSignal", "URL", "URLSearchParams", "FormData"];
const BINARY_CLASSES = ["ArrayBuffer", "Uint8Array", "Uint16Array", "Uint32Array", "Uint8ClampedArray", "Int8Array", "Int16Array", "Int32Array", "Float32Array", "Float64Array"];

// with --isolate=modules: what globalThis had under a name before a window took it (undefined: nothing)
const originalDescriptors = table();

const dataProperty = (value, enumerable) => ({ __proto__: null, value, writable: true, enumerable, configurable: true });
function windowProperty(win, key) {
  const initial = win[key];
  const first = apply(charCodeAt, key, [0]);
  const bound = typeof initial === "function" && first >= 97 && first <= 122 && apply(bind, initial, [win]);
  let isOverridden = false, override;
  return {
    __proto__: null,
    get() { return isOverridden ? override : bound || win[key]; },
    set(value) {
      isOverridden = true;
      override = value;
      // A read-only name of the window, such as `document`, throws here. What globalThis gives is the new value all the same.
      try { win[key] = value; } catch {}
    },
    // not enumerable, so a name that globalThis has keeps that of its own
    configurable: true,
  };
}
// { window, properties: name -> descriptor, keys: the names in their order }
function windowProperties(win, additionalKeys) {
  const properties = table(), keys = [];
  const take = key => { if (key in properties) return; properties[key] = windowProperty(win, key); push(keys, key); };
  for (let i = 0; i < additionalKeys.length; i++) take(additionalKeys[i]);
  for (let i = 0; i < KEYS.length; i++) take(KEYS[i]);
  const names = getOwnPropertyNames(win);
  for (let i = 0; i < names.length; i++) {
    const key = names[i];
    // With --isolate=modules a name can be on globalThis only because the window of the last file put it there.
    const isFromLastWindow = key in originalDescriptors && !originalDescriptors[key];
    if (!(key in G) || isFromLastWindow || key === "onerror" || key === "onmessage") take(key);
  }
  for (let i = 0; i < SELF_KEYS.length; i++) properties[SELF_KEYS[i]] = dataProperty(G, true);
  const document = win.document;
  if (document?.defaultView) defineProperty(document, "defaultView", { __proto__: null, get: () => G, enumerable: true, configurable: true });
  return { window: win, properties, keys };
}

// As vitest and Jest: an error of the window goes to the runner unless the file listens for "error" itself.
// Only calls of addEventListener and removeEventListener are counted.
function catchWindowErrors(win, properties) {
  let listenersOfPreloads = 0, listenersOfFile = 0;
  const addedByPreloads = new MapC();
  const addEventListener = apply(bind, win.addEventListener, [win]);
  const removeEventListener = apply(bind, win.removeEventListener, [win]);
  const report = event => {
    const error = event.error;
    if (listenersOfPreloads + listenersOfFile === 0 && error != null) {
      T.caught(error);
      event.preventDefault();
    }
  };
  // while the event is captured, so that a listener an earlier file left cannot stop it first
  addEventListener("error", event => { if (event.eventPhase === 2) report(event); }, true);
  // what comes up from an element is told when it bubbles, as in vitest
  addEventListener("error", event => { if (event.eventPhase === 3) report(event); });
  properties.addEventListener.set(function (...args) {
    if (args[0] === "error") {
      if (T.preloading) { listenersOfPreloads++; apply(mapSet, addedByPreloads, [args[1], true]); }
      else listenersOfFile++;
    }
    return apply(addEventListener, this, args);
  });
  properties.removeEventListener.set(function (...args) {
    if (args[0] === "error" && listenersOfPreloads + listenersOfFile > 0) {
      // the count of the file starts again with each file, so a listener of a preload that a file removes leaves the other count
      if (T.preloading || apply(mapDelete, addedByPreloads, [args[1]])) listenersOfPreloads--;
      else listenersOfFile--;
    }
    return apply(removeEventListener, this, args);
  });
  return () => { listenersOfFile = 0; };
}

// globalThis keeps the AbortSignal that fetch knows, and addEventListener of jsdom takes only its own.
function acceptNativeAbortSignals(win) {
  const controllers = new WeakMapC();
  const JSDOMAbortController = win.AbortController, JSDOMAbortSignal = win.AbortSignal;
  const original = win.EventTarget.prototype.addEventListener;
  win.EventTarget.prototype.addEventListener = function addEventListener(type, callback, options) {
    const signal = typeof options === "object" ? options?.signal : undefined;
    if (signal != null && !(signal instanceof JSDOMAbortSignal)) {
      let controller = apply(weakGet, controllers, [signal]);
      if (!controller) {
        const created = controller = new JSDOMAbortController();
        if (signal.aborted) created.abort(signal.reason);
        else signal.addEventListener("abort", () => created.abort(signal.reason));
        apply(weakSet, controllers, [signal, created]);
      }
      options = { __proto__: null, ...options, signal: controller.signal };
    }
    return apply(original, this, [type, callback, options]);
  };
}

// jsdom has no public way to read the bytes of a Blob at once.
function blobImplGetter(requireFromTest, win) {
  const ids = ["jsdom/lib/generated/idl/utils.js", "jsdom/lib/jsdom/living/generated/utils.js"];
  for (let i = 0; i < ids.length; i++) {
    try {
      const implForWrapper = requireFromTest(ids[i]).implForWrapper;
      if (typeof implForWrapper === "function") return implForWrapper;
    } catch {}
  }
  const implSymbol = getOwnPropertySymbols(new win.Blob())[0];
  return blob => blob[implSymbol];
}

function addProperty(globals, key, value) {
  if (!(key in globals.properties)) push(globals.keys, key);
  globals.properties[key] = value;
}

// reportError() of the runtime knows nothing of the window.
function addReportError(win, globals) {
  if (typeof win.reportError === "function") return;
  function reportError(error) {
    if (arguments.length === 0) throw new TypeErrorC("reportError requires at least 1 argument, but only 0 were passed");
    const message = typeof error === "object" && error !== null && typeof error.message === "string" ? error.message : StringC(error);
    if (win.dispatchEvent(new win.ErrorEvent("error", { cancelable: true, message, error }))) G.console.error(error);
  }
  addProperty(globals, "reportError", dataProperty(reportError, false));
}

// The window's classes of bytes are of another realm than what the runtime makes: a Buffer, what TextEncoder, fetch or fs give.
function acceptBinaryDataOfOtherRealms(win) {
  const types = N.builtin("util/types");
  for (let i = 0; i < BINARY_CLASSES.length; i++) {
    const name = BINARY_CLASSES[i];
    const constructor = win[name];
    if (typeof constructor !== "function" || constructor === G[name]) continue;
    const isInstance = types["is" + name];
    defineProperty(constructor, hasInstance, {
      __proto__: null,
      // a subclass inherits this function, and has only its own instances
      value(value) { return apply(ordinaryHasInstance, this, [value]) || this === constructor && isInstance(value); },
      configurable: true,
    });
  }
}

function createJSDOM(requireFromTest, exports, options) {
  const { CookieJar, JSDOM, ResourceLoader, VirtualConsole } = exports;
  if (typeof JSDOM !== "function") return "the package does not export JSDOM";
  const {
    html = "<!DOCTYPE html>", userAgent, url = "http://localhost:3000", contentType = "text/html", pretendToBeVisual = true,
    includeNodeLocations = false, runScripts = "dangerously", resources, console: forwardsConsole = false, cookieJar = false,
    ...restOptions
  } = options;
  let virtualConsole;
  if (forwardsConsole) {
    virtualConsole = new VirtualConsole();
    // jsdom 27 gave sendTo() the name forwardTo()
    if ("sendTo" in virtualConsole) virtualConsole.sendTo(G.console);
    else virtualConsole.forwardTo(G.console);
  }
  const dom = new JSDOM(html, {
    pretendToBeVisual, runScripts, url, virtualConsole,
    cookieJar: cookieJar ? new CookieJar() : undefined,
    includeNodeLocations, contentType,
    // jsdom 28 takes an object of options where ResourceLoader was
    ...(ResourceLoader ? { resources: resources ?? (userAgent ? new ResourceLoader({ userAgent }) : undefined), userAgent } : { resources: userAgent ? { userAgent } : resources }),
    ...restOptions,
  });
  const win = dom.window;
  acceptNativeAbortSignals(win);
  const globals = windowProperties(win, []);
  const forgetLastFile = catchWindowErrors(win, globals.properties);

  const NativeBlob = G.Blob, NativeFormData = G.FormData, NativeRequest = G.Request, NativeURL = G.URL;
  const getBlobImpl = blobImplGetter(requireFromTest, win);
  // jsdom 28 gave `_buffer` the name `_bytes`
  const toNativeBlob = blob => { const impl = getBlobImpl(blob); return new NativeBlob([impl._bytes ?? impl._buffer], { type: blob.type }); };
  const toNativeFormData = formData => {
    const native = new NativeFormData();
    // every Blob in a FormData is a File
    formData.forEach((value, key) => { if (value instanceof win.Blob) native.append(key, toNativeBlob(value), value.name); else native.append(key, value); });
    return native;
  };
  const compat = {
    Request: class extends NativeRequest {
      constructor(input, init) {
        const body = init?.body;
        if (body instanceof win.Blob) init = { ...init, body: toNativeBlob(body) };
        else if (body instanceof win.FormData) init = { ...init, body: toNativeFormData(body) };
        super(input, init);
      }
      static [Symbol.hasInstance](instance) { return instance instanceof NativeRequest; }
    },
    URL: class extends NativeURL {
      static createObjectURL(blob) { return NativeURL.createObjectURL(blob instanceof win.Blob ? toNativeBlob(blob) : blob); }
      static [Symbol.hasInstance](instance) { return instance instanceof NativeURL; }
    },
  };
  addProperty(globals, "jsdom", dataProperty(dom, true));
  addProperty(globals, "Request", dataProperty(compat.Request, false));
  addProperty(globals, "URL", dataProperty(compat.URL, false));
  addReportError(win, globals);
  acceptBinaryDataOfOtherRealms(win);
  return { window: win, properties: globals.properties, keys: globals.keys, forgetLastFile, close: () => win.close() };
}

const windowClassOfHappyDOM = exports => exports.GlobalWindow || exports.Window;
function createHappyDOM(requireFromTest, exports, options) {
  const Window = windowClassOfHappyDOM(exports);
  if (typeof Window !== "function") return "the package does not export Window";
  const win = new Window({ ...options, console: G.console, url: options.url || "http://localhost:3000", settings: { ...options.settings, disableErrorCapturing: true } });
  const globals = windowProperties(win, HAPPY_DOM_KEYS);
  addReportError(win, globals);
  return {
    window: win, properties: globals.properties, keys: globals.keys,
    async close() {
      if (win.close && win.happyDOM.abort) { await win.happyDOM.abort(); win.close(); }
      else win.happyDOM.cancelAsync();
    },
  };
}

// ---- the own properties of objects that outlive a test file, and what a file changed of them put back (saved_properties.ts)
const descriptorOf = (object, key) => { const d = getOwnPropertyDescriptor(object, key); return d && { __proto__: null, ...d }; };
const isSame = (current, saved) => { const x = current.value, y = saved.value; return (x === y ? x !== 0 || 1 / x === 1 / y : x !== x && y !== y) && current.get === saved.get && current.set === saved.set; };
// walks the roots, every function that is reached from them, and their prototypes; gives the function that puts back
function saveProperties(roots) {
  const objects = [], saved = [], seen = new MapC();
  const work = [];
  const save = object => { if (apply(mapHas, seen, [object])) return; apply(mapSet, seen, [object, true]); push(work, object); };
  for (let i = 0; i < roots.length; i++) save(roots[i]);
  for (let at = 0; at < work.length; at++) {
    const object = work[at], properties = new MapC();
    push(objects, object);
    push(saved, properties);
    const keys = ownKeys(object);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i], descriptor = descriptorOf(object, key);
      if (!descriptor) continue;
      apply(mapSet, properties, [key, descriptor]);
      const value = descriptor.value;
      if (typeof value === "function" || typeof value === "object" && value !== null && key === "prototype") save(value);
      if (descriptor.get) save(descriptor.get);
      if (descriptor.set) save(descriptor.set);
    }
    const prototype = getPrototypeOf(object);
    if (prototype) save(prototype);
  }
  const restoreOne = (object, properties) => {
    const keys = ownKeys(object);
    let found = 0;
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i], was = apply(mapGet, properties, [key]);
      if (!was) { N.dropRaw(object, key); continue; }
      found++;
      const current = descriptorOf(object, key);
      if (isSame(current, was)) continue;
      if (!current.configurable) {
        if (was.configurable) { if (!isExtensible(object)) continue; N.dropRaw(object, key); }
        // a built-in object can have a read-only property that gives a new value each time it is read
        else if (!current.writable) continue;
      }
      defineProperty(object, key, was);
    }
    if (found === properties.size) return;
    const all = [];
    apply(mapForEach, properties, [(was, key) => { push(all, key); }]);
    for (let i = 0; i < all.length; i++) if (!getOwnPropertyDescriptor(object, all[i])) defineProperty(object, all[i], apply(mapGet, properties, [all[i]]));
  };
  return function restore() { for (let i = 0; i < objects.length; i++) { try { restoreOne(objects[i], saved[i]); } catch {} } };
}

// ---- the package
// Without --isolate the modules outlive a file and hold on to nodes of the document, so the window outlives it too.
const kept = table();
// require() of a module that waits at its top level throws only the first time, so the error is kept for every file
const failedToLoad = table();
const isClosed = window => window.closed || !window.document;
// With --rerun-each, for a file that closed its window. Its preloads do not run again, so what they patched stays.
let isOpeningAgain = false;
function beforeLoadingFileAgain(environment) {
  environment.forgetLastFile?.();
  return isOpeningAgain = isClosed(environment.window);
}
// jsdom reads its default style sheet with the first window that is asked for a computed style, and keeps that window.
function openWindowForJSDOMToKeep(exports) {
  try {
    const window = new exports.JSDOM().window;
    window.getComputedStyle(window.document.documentElement);
    window.close();
  } catch {}
}
// jsdom makes its classes for each window. The windows of happy-dom share most of theirs, and the package does not
// give them all by name: they are taken from a window that is no test file's.
function saveClassesOfHappyDOM(exports) {
  const shared = [];
  try {
    const win = new (windowClassOfHappyDOM(exports))();
    const keys = windowProperties(win, HAPPY_DOM_KEYS).keys;
    for (let i = 0; i < keys.length; i++) {
      const value = win[keys[i]];
      if (!isObject(value)) continue;
      const prototype = getPrototypeOf(value);
      // such as NodeFilter; an instance of a class, such as `document`, is of this window alone
      if (typeof value === "function" || prototype === ObjectPrototype) push(shared, value);
      else if (prototype) push(shared, prototype);
    }
  } catch { return undefined; }
  return saveProperties(shared);
}
// happy-dom holds a window until it is destroyed, and since version 18 `win.close()` destroys only one that a script opened.
function windowsHeldByHappyDOM(requireFromTest, packagePath, exports) {
  try {
    const path = apply(replace, packagePath, [/index(\.c?js)$/, "window/WindowBrowserContext$1"]);
    const frames = requireFromTest(path).default[exports.PropertySymbol.browserFrames];
    if (frames instanceof MapC) return frames;
  } catch {}
  return undefined;
}
const loadedHappyDOMs = table();
// all of them: the packages share the built-in objects
function resetHappyDOM() {
  for (const path in loadedHappyDOMs) {
    const h = loadedHappyDOMs[path];
    h.restoreClasses?.();
    if (h.heldWindows) apply(mapClear, h.heldWindows, []);
  }
}

function findPackage(name, file, outlivesTestFiles) {
  const requireFromTest = N.builtin("module").createRequire(file);
  let packagePath;
  try { packagePath = requireFromTest.resolve(name); } catch { return "cannot find package \"" + name + "\"\nnote: to install it, run \"bun add -d " + name + "\""; }
  return {
    packagePath, requireFromTest,
    load(isForSameFile) {
      if (packagePath in failedToLoad) throw failedToLoad[packagePath].error;
      if (!isForSameFile) resetHappyDOM();
      const isLoaded = packagePath in requireFromTest.cache;
      let exports;
      try { exports = requireFromTest(packagePath); } catch (error) { failedToLoad[packagePath] = { error }; throw error; }
      if (outlivesTestFiles && !isLoaded && name === "jsdom") openWindowForJSDOMToKeep(exports);
      if (outlivesTestFiles && name === "happy-dom" && !(isLoaded && packagePath in loadedHappyDOMs))
        loadedHappyDOMs[packagePath] = { restoreClasses: saveClassesOfHappyDOM(exports), heldWindows: windowsHeldByHappyDOM(requireFromTest, packagePath, exports) };
      return exports;
    },
  };
}

// a window for the file: the environment, or a text that says why there is none
function open(name, optionsText, file, keep, beforeCreating, sharesGlobal) {
  const isForSameFile = isOpeningAgain;
  isOpeningAgain = false;
  const found = findPackage(name, file, !keep);
  if (typeof found === "string") return found;
  // with --isolate, what the package holds of a file is let go when the file is over
  const forgetTestFile = !keep && !sharesGlobal && name === "happy-dom" ? resetHappyDOM : undefined;
  const id = found.packagePath + "\n" + (optionsText ?? "");
  const last = kept[id];
  if (last && !isClosed(last.window)) return last;
  // which names a new window gives globalThis depends on the names that are there
  beforeCreating();

  let options;
  try { options = optionsText === undefined ? undefined : parseJSON(optionsText); } catch (error) { return "its options are not JSON: " + error.message; }
  const exports = found.load(isForSameFile);
  const environment = (name === "jsdom" ? createJSDOM : createHappyDOM)(found.requireFromTest, exports, options ?? {});
  if (typeof environment === "string") return environment;
  if (keep) kept[id] = environment;
  if (forgetTestFile) {
    const close = environment.close;
    environment.close = async () => {
      const isFileDone = !isOpeningAgain;
      try { await close(); } finally { if (isFileDone) forgetTestFile(); }
    };
  }
  return environment;
}

// ---- the names on globalThis
// A test file reads the names of its window. The built-in parts of this runtime go on reading what globalThis had under
// a name before the window took it (N.shadow, jsvm.cx), as the native code of Bun does.
const shadowed = table(), ABSENT = { __proto__: null, get: undefined, set: undefined, configurable: true };
let shadows = 0;
const shadow = (key, original) => {
  if (!(key in shadowed) && shadows++ === 0) N.shadow(shadowed);
  defineProperty(shadowed, key, original ? { __proto__: null, ...original, configurable: true } : ABSENT);
};
const unshadow = key => { if (key in shadowed) { delete shadowed[key]; if (--shadows === 0) N.shadow(); } };
const ownProperty = key => descriptorOf(G, key);
const putBack = (key, original) => {
  try {
    if (original) defineProperty(G, key, original);
    else if (!delete G[key]) return false;
    unshadow(key);
    return true;
  } catch { return false; }
};

// Without --isolate the names of the last file stay until a file needs another environment.
let left;    // { environment, teardown, leave }

function enter(name, environment, keep) {
  const properties = environment.properties, keys = environment.keys;
  const defined = [], originals = [];
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i], descriptor = properties[key];
    if (!descriptor) continue;
    const original = ownProperty(key);
    if (original?.configurable === false) continue;
    try { defineProperty(G, key, descriptor); } catch (error) {
      for (let j = defined.length; j--;) putBack(defined[j], originals[j]);
      return "cannot define \"" + key + "\" on globalThis: " + error.message;
    }
    push(defined, key);
    push(originals, original);
    shadow(key, original);
  }
  environment.forgetLastFile?.();

  function teardown(isLoadingFileAgain) {
    if (isLoadingFileAgain) return beforeLoadingFileAgain(environment);
    // what cannot be put back is the error of this file, not of the next one
    if (!keep || !isExtensible(G)) return leave();
    for (let i = 0; i < defined.length; i++) if (ownProperty(defined[i])?.configurable === false) return leave();
    left = { environment, teardown, leave };
    return true;
  }
  function leave() {
    let stuck;
    for (let i = 0; i < defined.length; i++) {
      const key = defined[i], ours = properties[key];
      // what the file (or a preload) defined anew stays for the next file in this environment
      const current = ownProperty(key);
      if (current) properties[key] = current; else delete properties[key];
      if (putBack(key, originals[i])) continue;
      // an error only when the name that stays is still ours, not one the file made fixed
      if (!current || current.get === ours.get && current.value === ours.value) stuck ??= key;
    }
    const closed = keep ? undefined : environment.close();
    if (stuck !== undefined) throw new ErrorC("Cannot tear down the \"" + name + "\" test environment: globalThis." + stuck + " can no longer be redefined");
    return closed;
  }
  return teardown;
}

// With --isolate=modules every file has a new window and globalThis is shared: each accessor is defined once and forwards
// to the window of the file that runs.
let currentWindowProperties;
const forwarders = table();
function forwarder(key) {
  return forwarders[key] ??= {
    __proto__: null,
    get() {
      if (currentWindowProperties) { const get = currentWindowProperties[key]?.get; return get ? apply(get, this, []) : undefined; }
      const original = originalDescriptors[key];
      return original?.get ? apply(original.get, this, []) : original?.value;
    },
    set(value) { const set = currentWindowProperties?.[key]?.set; if (set) apply(set, this, [value]); },
    configurable: true,
  };
}
function uninstallFromSharedGlobal() {
  currentWindowProperties = undefined;
  for (const key in originalDescriptors) putBack(key, originalDescriptors[key]);
  clear(originalDescriptors);
}
function installOnSharedGlobal(environment) {
  const properties = environment.properties, keys = environment.keys;
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i], windowDescriptor = properties[key];
    if (!windowDescriptor) continue;
    const descriptor = windowDescriptor.get ? forwarder(key) : windowDescriptor;
    const current = ownProperty(key);
    if (current?.configurable === false) continue;
    if (current && current.get === descriptor.get && current.value === descriptor.value) continue;
    const isFirst = !(key in originalDescriptors);
    if (isFirst) originalDescriptors[key] = current;
    defineProperty(G, key, descriptor);
    if (isFirst) shadow(key, current);
  }
  // the names that only the window before had
  for (const key in originalDescriptors) {
    if (key in properties) continue;
    putBack(key, originalDescriptors[key]);
    delete originalDescriptors[key];
  }
  currentWindowProperties = properties;
}
const cannotSetUp = (name, file, why) => "Cannot set up the \"" + name + "\" test environment for \"" + file + "\": " + why;
const setupError = message => { const error = new ErrorC(message); captureStackTrace(error, setup); return error; };
function setupSharedGlobal(name, optionsText, file, isFromComment) {
  if (name === "node") return uninstallFromSharedGlobal();
  // a window keeps what it reads from globalThis, such as `URL`, which must not be of the window of the last file
  if (!isOpeningAgain) currentWindowProperties = undefined;
  let result;
  try { result = open(name, optionsText, file, false, () => {}, true); } catch (error) {
    if (!isFromComment) throw error;
    result = StringC(error?.message ?? error);
  }
  if (typeof result === "string") {
    uninstallFromSharedGlobal();
    const message = cannotSetUp(name, file, result);
    if (isFromComment) return message;
    throw setupError(message);
  }
  const environment = result;
  installOnSharedGlobal(environment);
  return function teardown(isLoadingFileAgain) { return isLoadingFileAgain ? beforeLoadingFileAgain(environment) : environment.close(); };
}

// Gives the function that tears down, or undefined when nothing is to tear down (a preload has made a DOM of its own).
// When it cannot be set up it throws, or gives the text of a warning if the environment was asked for by a comment.
function setup(name, optionsText, file, keep, isFromComment, sharesGlobal) {
  if (sharesGlobal) return setupSharedGlobal(name, optionsText, file, isFromComment);
  let last = left;
  left = undefined;
  const leaveLast = () => { const leave = last.leave; last = undefined; leave(); };
  if (name === "node") return last && leaveLast();
  if (!last && "document" in G) return undefined;

  let result;
  try { result = open(name, optionsText, file, keep, () => last && leaveLast(), false); } catch (error) {
    if (last) leaveLast();
    if (!isFromComment) throw error;
    result = StringC(error?.message ?? error);
  }
  if (last) {
    const environment = last.environment, teardown = last.teardown;
    if (result === environment) { environment.forgetLastFile?.(); return teardown; }
    leaveLast();
    if ("document" in G) return undefined;
  }
  if (typeof result !== "string") result = enter(name, result, keep);
  if (typeof result !== "string") return result;

  const message = cannotSetUp(name, file, result);
  if (isFromComment) return message;
  throw setupError(message);
}

// ---- the files (environment.rs)
let isLeft = false;    // the names of the last file are still on globalThis
const warn = text => { T.beforePrint(); T.err("<r><yellow>warn<r><d>:<r> "); T.raw(text + "\n"); };
const note = text => { T.err("<r><blue>note<r><d>:<r> "); T.raw(text + "\n"); };
function setupFor(flags, kind, options, path, isFromComment) {
  const wasLeft = isLeft;
  isLeft = false;
  if (kind === "node" && !wasLeft && !flags.sharesGlobal) return undefined;
  const teardown = setup(kind, options, path, !flags.isolate, isFromComment, flags.sharesGlobal);
  if (typeof teardown === "string") { warn(teardown); return undefined; }
  return typeof teardown === "function" ? teardown : undefined;
}
function teardownOf(fn) {
  let error;
  try {
    const result = fn(false);
    if (!(result instanceof PromiseC)) { if (result === true) isLeft = true; return; }
    let state = 0, reason;
    apply(then, result, [() => { state = 1; }, e => { state = 2; reason = e; }]);
    // the time of a hook; no timer runs for it, so it is looked at when the loop has had a turn
    const timeout = T.opt.timeout, deadline = N.mono() + timeout;
    let nothingLeft = false;
    while (state === 0) {
      if (!N.turn()) { nothingLeft = state === 0; break; }
      if (timeout !== 0 && N.mono() > deadline) break;
    }
    if (state === 1) return;
    if (state === 2) error = reason;
    else if (nothingLeft) error = setupError("The test environment never finished closing\nnote: the event loop is empty, so nothing can settle it anymore");
    else error = setupError("The test environment did not finish closing within " + timeout + "ms");
  } catch (e) { error = e; }
  T.unhandled(error, false);
}
function ofFile(path, project, flags) {
  project ??= "node";
  let text = "";
  try { text = N.mods.text(path) ?? ""; } catch {}    // a file that cannot be read is told of when it is loaded
  const pragmas = find(text);
  const comment = pragmas.environment;
  const options = pragmas.options === "" ? undefined : pragmas.options;    // as Vitest: JSON.parse(text || "null")
  let fresh = true, teardown;
  function enterIt(preloads) {
    let kind = project;
    if (comment !== undefined) {
      if (isSupported(comment)) kind = comment;
      else {
        // only a warning: files with comments that `bun test` passed over for years keep running
        warn("The " + JSON.stringify(comment) + " test environment requested by " + JSON.stringify(path) + " is not supported");
        note("the supported environments are \"node\", \"jsdom\" and \"happy-dom\"");
        kind = "node";
      }
    }
    // Without --isolate the preloads run once: in the environment of the project, not in that of the first file.
    if (preloads && !flags.isolate && (kind !== project || options !== undefined)) {
      const ofProject = setupFor(flags, project, undefined, path, false);
      let failed;
      try { preloads(); } catch (error) { failed = { error }; }
      preloads = undefined;
      if (ofProject) teardownOf(ofProject);
      if (failed) throw failed.error;
    }
    teardown = setupFor(flags, kind, options, path, comment !== undefined);
    if (preloads) preloads();
  }
  return {
    comment, options,
    load(again, preloads) {
      if (fresh) { fresh = false; enterIt(preloads); return; }
      if (!teardown) return;
      // a further run of --rerun-each needs a new environment only when the window was closed
      if (teardown(true)) { this.teardown(); enterIt(undefined); }
    },
    teardown() { const fn = teardown; teardown = undefined; if (fn) teardownOf(fn); },
  };
}
return { ofFile, find, isEnvironmentGlobal: key => key in originalDescriptors };
