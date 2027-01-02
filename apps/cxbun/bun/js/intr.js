// What the files of Bun's src/js use and JavaScript does not have: the names that begin with $. The codes and the
// messages follow Bun's src/jsc/bindings/ErrorCode.ts and ErrorCode.cpp.
const Y = N.sys, O = Object, I = O.create(null);
const typeErrors = new Set("ERR_AMBIGUOUS_ARGUMENT ERR_ARG_NOT_ITERABLE ERR_ASYNC_CALLBACK ERR_ASYNC_TYPE ERR_BODY_ALREADY_USED ERR_CONSOLE_WRITABLE_STREAM ERR_CONSTRUCT_CALL_INVALID ERR_CONSTRUCT_CALL_REQUIRED ERR_CRYPTO_ECDH_INVALID_FORMAT ERR_CRYPTO_INVALID_AUTH_TAG ERR_CRYPTO_INVALID_CURVE ERR_CRYPTO_INVALID_DIGEST ERR_CRYPTO_INVALID_IV ERR_CRYPTO_INVALID_JWK ERR_CRYPTO_INVALID_KEY_OBJECT_TYPE ERR_ENCODING_INVALID_ENCODED_DATA ERR_FEATURE_UNAVAILABLE_ON_PLATFORM ERR_FORMDATA_PARSE_ERROR ERR_HTTP_INVALID_HEADER_VALUE ERR_HTTP2_ALTSVC_INVALID_ORIGIN ERR_HTTP2_ALTSVC_LENGTH ERR_HTTP2_HEADER_SINGLE_VALUE ERR_HTTP2_INVALID_HEADER_VALUE ERR_HTTP2_INVALID_ORIGIN ERR_HTTP2_INVALID_PSEUDOHEADER ERR_HTTP2_ORIGIN_LENGTH ERR_HTTP2_PSEUDOHEADER_NOT_ALLOWED ERR_HTTP2_INVALID_SETTING_VALUE ERR_ILLEGAL_CONSTRUCTOR ERR_INCOMPATIBLE_OPTION_PAIR ERR_INVALID_ARG_TYPE ERR_INVALID_ARG_VALUE ERR_INVALID_CHAR ERR_INVALID_CURSOR_POS ERR_INVALID_FD_TYPE ERR_INVALID_FILE_URL_HOST ERR_INVALID_FILE_URL_PATH ERR_INVALID_HANDLE_TYPE ERR_INVALID_HTTP_TOKEN ERR_INVALID_IP_ADDRESS ERR_INVALID_MIME_SYNTAX ERR_INVALID_OBJECT_DEFINE_PROPERTY ERR_INVALID_PROTOCOL ERR_INVALID_RETURN_VALUE ERR_INVALID_THIS ERR_INVALID_URL_SCHEME ERR_INVALID_URL ERR_MISSING_ARGS ERR_MISSING_PASSPHRASE ERR_MODULE_LINK_MISMATCH ERR_PARSE_ARGS_INVALID_OPTION_VALUE ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL ERR_PARSE_ARGS_UNKNOWN_OPTION ERR_POSTGRES_INVALID_BACKEND_KEY_DATA ERR_POSTGRES_INVALID_BINARY_DATA ERR_POSTGRES_INVALID_BYTE_SEQUENCE ERR_POSTGRES_INVALID_CHARACTER ERR_POSTGRES_UNSUPPORTED_ARRAY_FORMAT ERR_POSTGRES_UNSUPPORTED_BYTEA_FORMAT ERR_POSTGRES_UNSUPPORTED_INTEGER_SIZE ERR_SOCKET_BAD_BUFFER_SIZE ERR_SOCKET_BAD_TYPE ERR_STREAM_ITER_MISSING_FLAG ERR_STREAM_NULL_VALUES ERR_TLS_INVALID_CONTEXT ERR_TLS_INVALID_PROTOCOL_METHOD ERR_TLS_INVALID_PROTOCOL_VERSION ERR_TLS_PROTOCOL_VERSION_CONFLICT ERR_TLS_ALPN_CALLBACK_WITH_PROTOCOLS ERR_UNESCAPED_CHARACTERS ERR_UNKNOWN_ENCODING ERR_UNKNOWN_SIGNAL ERR_WEBASSEMBLY_RESPONSE ERR_WORKER_UNSUPPORTED_OPERATION ERR_WORKER_PATH ERR_MISSING_OPTION ERR_VM_DYNAMIC_IMPORT_CALLBACK_MISSING ERR_TLS_ALPN_CALLBACK_INVALID_RESULT ERR_TRACE_EVENTS_CATEGORY_REQUIRED ERR_TRAILING_JUNK_AFTER_STREAM_END ERR_HTTP2_INVALID_CONNECTION_HEADERS ERR_INVALID_REPL_EVAL_CONFIG ERR_INVALID_REPL_INPUT ERR_ZIP_NOT_WRITABLE ERR_REQUIRE_ASYNC_MODULE".split(" ")), rangeErrors = new Set("ERR_BROTLI_INVALID_PARAM ERR_BUFFER_OUT_OF_BOUNDS ERR_BUFFER_TOO_LARGE ERR_CHILD_PROCESS_STDIO_MAXBUFFER ERR_CRYPTO_INVALID_KEYLEN ERR_CRYPTO_INVALID_KEYPAIR ERR_CRYPTO_INVALID_KEYTYPE ERR_CRYPTO_INVALID_MESSAGELEN ERR_CRYPTO_INVALID_SCRYPT_PARAMS ERR_CRYPTO_TIMING_SAFE_EQUAL_LENGTH ERR_ENCODING_NOT_SUPPORTED ERR_HTTP_INVALID_STATUS_CODE ERR_HTTP2_INFO_STATUS_NOT_ALLOWED ERR_HTTP2_INVALID_INFO_STATUS ERR_HTTP2_PING_LENGTH ERR_HTTP2_STATUS_INVALID ERR_INVALID_ADDRESS_FAMILY ERR_INVALID_ASYNC_ID ERR_MEMORY_ALLOCATION_FAILED ERR_OUT_OF_RANGE ERR_SOCKET_BAD_PORT ERR_ZSTD_INVALID_PARAM ERR_INVALID_BUFFER_SIZE ERR_ZIP_ARCHIVE_TOO_LARGE ERR_ZIP_ENTRY_TOO_LARGE".split(" "));
const otherErrors = { ERR_POSTGRES_SYNTAX_ERROR: SyntaxError, ERR_SOURCE_PHASE_NOT_DEFINED: SyntaxError, ERR_TLS_CERT_ALTNAME_FORMAT: SyntaxError, ERR_INVALID_URI: URIError };
const names = { ABORT_ERR: "AbortError", ERR_STREAM_RELEASE_LOCK: "AbortError", ERR_POSTGRES_AUTHENTICATION_FAILED_PBKDF2: "PostgresError", ERR_POSTGRES_CONNECTION_CLOSED: "PostgresError", ERR_POSTGRES_CONNECTION_TIMEOUT: "PostgresError", ERR_POSTGRES_EXPECTED_REQUEST: "PostgresError", ERR_POSTGRES_IDLE_TIMEOUT: "PostgresError", ERR_POSTGRES_INVALID_BACKEND_KEY_DATA: "PostgresError", ERR_POSTGRES_INVALID_BINARY_DATA: "PostgresError", ERR_POSTGRES_INVALID_BYTE_SEQUENCE: "PostgresError", ERR_POSTGRES_INVALID_CHARACTER: "PostgresError", ERR_POSTGRES_INVALID_MESSAGE_LENGTH: "PostgresError", ERR_POSTGRES_INVALID_MESSAGE: "PostgresError", ERR_POSTGRES_INVALID_SERVER_KEY: "PostgresError", ERR_POSTGRES_INVALID_SERVER_SIGNATURE: "PostgresError", ERR_POSTGRES_INVALID_TRANSACTION_STATE: "PostgresError", ERR_POSTGRES_LIFETIME_TIMEOUT: "PostgresError", ERR_POSTGRES_NOT_TAGGED_CALL: "PostgresError", ERR_POSTGRES_QUERY_CANCELLED: "PostgresError", ERR_POSTGRES_SASL_SIGNATURE_INVALID_BASE64: "PostgresError", ERR_POSTGRES_SASL_SIGNATURE_MISMATCH: "PostgresError", ERR_POSTGRES_SERVER_ERROR: "PostgresError", ERR_POSTGRES_SYNTAX_ERROR: "PostgresError", ERR_POSTGRES_TLS_NOT_AVAILABLE: "PostgresError", ERR_POSTGRES_TLS_UPGRADE_FAILED: "PostgresError", ERR_POSTGRES_UNEXPECTED_MESSAGE: "PostgresError", ERR_POSTGRES_UNKNOWN_AUTHENTICATION_METHOD: "PostgresError", ERR_POSTGRES_UNKNOWN_FORMAT_CODE: "PostgresError", ERR_POSTGRES_UNSAFE_TRANSACTION: "PostgresError", ERR_POSTGRES_UNSUPPORTED_ARRAY_FORMAT: "PostgresError", ERR_POSTGRES_UNSUPPORTED_AUTHENTICATION_METHOD: "PostgresError", ERR_POSTGRES_UNSUPPORTED_BYTEA_FORMAT: "PostgresError", ERR_POSTGRES_UNSUPPORTED_INTEGER_SIZE: "PostgresError", ERR_POSTGRES_CONNECTION_FAILED: "PostgresError", ERR_POSTGRES_CONNECTION_REFUSED: "PostgresError", ERR_MYSQL_CONNECTION_CLOSED: "MySQLError", ERR_MYSQL_CONNECTION_TIMEOUT: "MySQLError", ERR_MYSQL_IDLE_TIMEOUT: "MySQLError", ERR_MYSQL_LIFETIME_TIMEOUT: "MySQLError", ERR_MYSQL_CONNECTION_FAILED: "MySQLError", ERR_MYSQL_CONNECTION_REFUSED: "MySQLError", ERR_UNHANDLED_REJECTION: "UnhandledPromiseRejection", ERR_REDIS_AUTHENTICATION_FAILED: "RedisError", ERR_REDIS_CONNECTION_CLOSED: "RedisError", ERR_REDIS_CONNECTION_TIMEOUT: "RedisError", ERR_REDIS_IDLE_TIMEOUT: "RedisError", ERR_REDIS_INVALID_ARGUMENT: "RedisError", ERR_REDIS_INVALID_ARRAY: "RedisError", ERR_REDIS_INVALID_BULK_STRING: "RedisError", ERR_REDIS_INVALID_COMMAND: "RedisError", ERR_REDIS_INVALID_DATABASE: "RedisError", ERR_REDIS_INVALID_ERROR_STRING: "RedisError", ERR_REDIS_INVALID_INTEGER: "RedisError", ERR_REDIS_INVALID_PASSWORD: "RedisError", ERR_REDIS_INVALID_RESPONSE: "RedisError", ERR_REDIS_INVALID_RESPONSE_TYPE: "RedisError", ERR_REDIS_INVALID_SIMPLE_STRING: "RedisError", ERR_REDIS_INVALID_STATE: "RedisError", ERR_REDIS_INVALID_USERNAME: "RedisError", ERR_REDIS_TLS_NOT_AVAILABLE: "RedisError", ERR_REDIS_TLS_UPGRADE_FAILED: "RedisError", ERR_REDIS_SERVER_ERROR: "RedisError" };
const codes = "ABORT_ERR ERR_ACCESS_DENIED ERR_AMBIGUOUS_ARGUMENT ERR_ARG_NOT_ITERABLE ERR_ASSERTION ERR_ASYNC_CALLBACK ERR_ASYNC_TYPE ERR_BODY_ALREADY_USED ERR_BORINGSSL ERR_ZSTD ERR_BROTLI_INVALID_PARAM ERR_BUFFER_OUT_OF_BOUNDS ERR_BUFFER_TOO_LARGE ERR_CHILD_PROCESS_IPC_REQUIRED ERR_CHILD_PROCESS_STDIO_MAXBUFFER ERR_CLOSED_MESSAGE_PORT ERR_CONSOLE_WRITABLE_STREAM ERR_CONSTRUCT_CALL_INVALID ERR_CONSTRUCT_CALL_REQUIRED ERR_CRYPTO_CUSTOM_ENGINE_NOT_SUPPORTED ERR_CRYPTO_ECDH_INVALID_FORMAT ERR_CRYPTO_ECDH_INVALID_PUBLIC_KEY ERR_CRYPTO_HASH_FINALIZED ERR_CRYPTO_HASH_UPDATE_FAILED ERR_CRYPTO_INCOMPATIBLE_KEY_OPTIONS ERR_CRYPTO_INCOMPATIBLE_KEY ERR_CRYPTO_INVALID_AUTH_TAG ERR_CRYPTO_INVALID_CURVE ERR_CRYPTO_INVALID_DIGEST ERR_CRYPTO_INVALID_IV ERR_CRYPTO_INVALID_JWK ERR_CRYPTO_INVALID_KEY_OBJECT_TYPE ERR_CRYPTO_INVALID_KEYLEN ERR_CRYPTO_INVALID_KEYPAIR ERR_CRYPTO_INVALID_KEYTYPE ERR_CRYPTO_INVALID_MESSAGELEN ERR_CRYPTO_INVALID_SCRYPT_PARAMS ERR_CRYPTO_INVALID_STATE ERR_CRYPTO_JWK_UNSUPPORTED_CURVE ERR_CRYPTO_JWK_UNSUPPORTED_KEY_TYPE ERR_CRYPTO_OPERATION_FAILED ERR_CRYPTO_SIGN_KEY_REQUIRED ERR_CRYPTO_TIMING_SAFE_EQUAL_LENGTH ERR_CRYPTO_UNKNOWN_CIPHER ERR_CRYPTO_UNKNOWN_DH_GROUP ERR_CRYPTO_UNSUPPORTED_OPERATION ERR_DIR_CLOSED ERR_DLOPEN_DISABLED ERR_DLOPEN_FAILED ERR_DNS_SET_SERVERS_FAILED ERR_ENCODING_INVALID_ENCODED_DATA ERR_ENCODING_NOT_SUPPORTED ERR_EVENT_RECURSION ERR_FEATURE_UNAVAILABLE_ON_PLATFORM ERR_FORMDATA_PARSE_ERROR ERR_FS_CP_DIR_TO_NON_DIR ERR_FS_CP_EINVAL ERR_FS_CP_FIFO_PIPE ERR_FS_CP_NON_DIR_TO_DIR ERR_FS_CP_SOCKET ERR_FS_CP_UNKNOWN ERR_FS_EISDIR ERR_HTTP_BODY_NOT_ALLOWED ERR_HTTP_HEADERS_SENT ERR_HTTP_CONTENT_LENGTH_MISMATCH ERR_HTTP_INVALID_HEADER_VALUE ERR_HTTP_INVALID_STATUS_CODE ERR_HTTP_REQUEST_TIMEOUT ERR_HTTP_TRAILER_INVALID ERR_HTTP_SOCKET_ASSIGNED ERR_HTTP2_ALTSVC_INVALID_ORIGIN ERR_HTTP2_ALTSVC_LENGTH ERR_HTTP2_CONNECT_AUTHORITY ERR_HTTP2_CONNECT_SCHEME ERR_HTTP2_CONNECT_PATH ERR_HTTP2_ERROR ERR_HTTP2_HEADER_SINGLE_VALUE ERR_HTTP2_HEADERS_AFTER_RESPOND ERR_HTTP2_HEADERS_SENT ERR_HTTP2_INFO_STATUS_NOT_ALLOWED ERR_HTTP2_INVALID_HEADER_VALUE ERR_HTTP2_INVALID_INFO_STATUS ERR_HTTP2_INVALID_ORIGIN ERR_HTTP2_INVALID_PSEUDOHEADER ERR_HTTP2_INVALID_SESSION ERR_HTTP2_INVALID_STREAM ERR_HTTP2_MAX_PENDING_SETTINGS_ACK ERR_HTTP2_NO_SOCKET_MANIPULATION ERR_HTTP2_ORIGIN_LENGTH ERR_HTTP2_OUT_OF_STREAMS ERR_HTTP2_PAYLOAD_FORBIDDEN ERR_HTTP2_PING_CANCEL ERR_HTTP2_PING_LENGTH ERR_HTTP2_PSEUDOHEADER_NOT_ALLOWED ERR_HTTP2_PUSH_DISABLED ERR_HTTP2_SEND_FILE_NOSEEK ERR_HTTP2_SEND_FILE ERR_HTTP2_SESSION_ERROR ERR_HTTP2_SOCKET_UNBOUND ERR_HTTP2_STATUS_101 ERR_HTTP2_STATUS_INVALID ERR_HTTP2_STREAM_ERROR ERR_HTTP2_TRAILERS_ALREADY_SENT ERR_HTTP2_TRAILERS_NOT_READY ERR_HTTP2_TOO_MANY_CUSTOM_SETTINGS ERR_HTTP2_TOO_MANY_INVALID_FRAMES ERR_HTTP2_UNSUPPORTED_PROTOCOL ERR_HTTP2_INVALID_SETTING_VALUE ERR_ILLEGAL_CONSTRUCTOR ERR_INCOMPATIBLE_OPTION_PAIR ERR_INVALID_ADDRESS ERR_INVALID_ADDRESS_FAMILY ERR_INVALID_ARG_TYPE ERR_INVALID_ARG_VALUE ERR_INVALID_ASYNC_ID ERR_INVALID_CHAR ERR_INVALID_CURSOR_POS ERR_INVALID_FD_TYPE ERR_INVALID_FILE_URL_HOST ERR_INVALID_FILE_URL_PATH ERR_INVALID_HANDLE_TYPE ERR_INVALID_HTTP_TOKEN ERR_INVALID_IP_ADDRESS ERR_INVALID_MIME_SYNTAX ERR_INVALID_MODULE ERR_INVALID_OBJECT_DEFINE_PROPERTY ERR_INVALID_PROTOCOL ERR_INVALID_RETURN_VALUE ERR_INVALID_STATE ERR_INVALID_THIS ERR_INVALID_URI ERR_INVALID_URL_SCHEME ERR_INVALID_URL ERR_IP_BLOCKED ERR_IPC_CHANNEL_CLOSED ERR_IPC_DISCONNECTED ERR_IPC_ONE_PIPE ERR_LOAD_SQLITE_EXTENSION ERR_MEMORY_ALLOCATION_FAILED ERR_METHOD_NOT_IMPLEMENTED ERR_MISSING_ARGS ERR_MISSING_PASSPHRASE ERR_MODULE_LINK_MISMATCH ERR_MODULE_NOT_FOUND ERR_MULTIPLE_CALLBACK ERR_OPERATION_FAILED ERR_OUT_OF_RANGE ERR_PARSE_ARGS_INVALID_OPTION_VALUE ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL ERR_PARSE_ARGS_UNKNOWN_OPTION ERR_POSTGRES_AUTHENTICATION_FAILED_PBKDF2 ERR_POSTGRES_CONNECTION_CLOSED ERR_POSTGRES_CONNECTION_TIMEOUT ERR_POSTGRES_EXPECTED_REQUEST ERR_POSTGRES_IDLE_TIMEOUT ERR_POSTGRES_INVALID_BACKEND_KEY_DATA ERR_POSTGRES_INVALID_BINARY_DATA ERR_POSTGRES_INVALID_BYTE_SEQUENCE ERR_POSTGRES_INVALID_CHARACTER ERR_POSTGRES_INVALID_MESSAGE_LENGTH ERR_POSTGRES_INVALID_MESSAGE ERR_POSTGRES_INVALID_SERVER_KEY ERR_POSTGRES_INVALID_SERVER_SIGNATURE ERR_POSTGRES_INVALID_TRANSACTION_STATE ERR_POSTGRES_LIFETIME_TIMEOUT ERR_POSTGRES_NOT_TAGGED_CALL ERR_POSTGRES_QUERY_CANCELLED ERR_POSTGRES_SASL_SIGNATURE_INVALID_BASE64 ERR_POSTGRES_SASL_SIGNATURE_MISMATCH ERR_POSTGRES_SERVER_ERROR ERR_POSTGRES_SYNTAX_ERROR ERR_POSTGRES_TLS_NOT_AVAILABLE ERR_POSTGRES_TLS_UPGRADE_FAILED ERR_POSTGRES_UNEXPECTED_MESSAGE ERR_POSTGRES_UNKNOWN_AUTHENTICATION_METHOD ERR_POSTGRES_UNKNOWN_FORMAT_CODE ERR_POSTGRES_UNSAFE_TRANSACTION ERR_POSTGRES_UNSUPPORTED_ARRAY_FORMAT ERR_POSTGRES_UNSUPPORTED_AUTHENTICATION_METHOD ERR_POSTGRES_UNSUPPORTED_BYTEA_FORMAT ERR_POSTGRES_UNSUPPORTED_INTEGER_SIZE ERR_PROXY_INVALID_CONFIG ERR_MYSQL_CONNECTION_CLOSED ERR_MYSQL_CONNECTION_TIMEOUT ERR_MYSQL_IDLE_TIMEOUT ERR_MYSQL_LIFETIME_TIMEOUT ERR_UNHANDLED_REJECTION ERR_S3_INVALID_ENDPOINT ERR_S3_INVALID_METHOD ERR_S3_INVALID_PATH ERR_S3_INVALID_SESSION_TOKEN ERR_S3_INVALID_SIGNATURE ERR_S3_MISSING_CREDENTIALS ERR_SCRIPT_EXECUTION_INTERRUPTED ERR_SCRIPT_EXECUTION_TIMEOUT ERR_SERVER_ALREADY_LISTEN ERR_SERVER_NOT_RUNNING ERR_SOCKET_ALREADY_BOUND ERR_SOCKET_BAD_BUFFER_SIZE ERR_SOCKET_BAD_PORT ERR_SOCKET_BAD_TYPE ERR_SOCKET_CLOSED_BEFORE_CONNECTION ERR_SOCKET_CLOSED ERR_SOCKET_CONNECTION_TIMEOUT ERR_SOCKET_DGRAM_IS_CONNECTED ERR_SOCKET_DGRAM_NOT_CONNECTED ERR_SOCKET_DGRAM_NOT_RUNNING ERR_SOURCE_PHASE_NOT_DEFINED ERR_STREAM_ALREADY_FINISHED ERR_STREAM_CANNOT_PIPE ERR_STREAM_DESTROYED ERR_STREAM_ITER_MISSING_FLAG ERR_STREAM_NULL_VALUES ERR_STREAM_PREMATURE_CLOSE ERR_STREAM_PUSH_AFTER_EOF ERR_STREAM_RELEASE_LOCK ERR_STREAM_UNABLE_TO_PIPE ERR_STREAM_UNSHIFT_AFTER_END_EVENT ERR_STREAM_WRAP ERR_STREAM_WRITE_AFTER_END ERR_STRING_TOO_LONG ERR_TLS_CERT_ALTNAME_FORMAT ERR_TLS_CERT_ALTNAME_INVALID ERR_TLS_HANDSHAKE_TIMEOUT ERR_TLS_INVALID_CONTEXT ERR_TLS_INVALID_PROTOCOL_METHOD ERR_TLS_INVALID_PROTOCOL_VERSION ERR_TLS_PROTOCOL_VERSION_CONFLICT ERR_TLS_PSK_SET_IDENTITY_HINT_FAILED ERR_TLS_RENEGOTIATION_DISABLED ERR_TLS_RENEGOTIATION_UNSUPPORTED ERR_TLS_REQUIRED_SERVER_NAME ERR_TLS_SNI_FROM_SERVER ERR_TLS_INVALID_STATE ERR_TLS_ALPN_CALLBACK_WITH_PROTOCOLS ERR_SSL_NO_CIPHER_MATCH ERR_UNAVAILABLE_DURING_EXIT ERR_UNCAUGHT_EXCEPTION_CAPTURE_ALREADY_SET ERR_UNESCAPED_CHARACTERS ERR_UNHANDLED_ERROR ERR_UNKNOWN_CREDENTIAL ERR_UNKNOWN_ENCODING ERR_UNKNOWN_SIGNAL ERR_ZSTD_INVALID_PARAM ERR_USE_AFTER_CLOSE ERR_WEBASSEMBLY_RESPONSE ERR_WORKER_INVALID_EXEC_ARGV ERR_WORKER_NOT_RUNNING ERR_WORKER_UNSUPPORTED_OPERATION ERR_WORKER_PATH ERR_ZLIB_INITIALIZATION_FAILED MODULE_NOT_FOUND ERR_INTERNAL_ASSERTION ERR_OSSL_EVP_INVALID_DIGEST ERR_KEY_GENERATION_JOB_FAILED ERR_MISSING_OPTION ERR_REDIS_AUTHENTICATION_FAILED ERR_REDIS_CONNECTION_CLOSED ERR_REDIS_CONNECTION_TIMEOUT ERR_REDIS_IDLE_TIMEOUT ERR_REDIS_INVALID_ARGUMENT ERR_REDIS_INVALID_ARRAY ERR_REDIS_INVALID_BULK_STRING ERR_REDIS_INVALID_COMMAND ERR_REDIS_INVALID_DATABASE ERR_REDIS_INVALID_ERROR_STRING ERR_REDIS_INVALID_INTEGER ERR_REDIS_INVALID_PASSWORD ERR_REDIS_INVALID_RESPONSE ERR_REDIS_INVALID_RESPONSE_TYPE ERR_REDIS_INVALID_SIMPLE_STRING ERR_REDIS_INVALID_STATE ERR_REDIS_INVALID_USERNAME ERR_REDIS_TLS_NOT_AVAILABLE ERR_REDIS_TLS_UPGRADE_FAILED HPE_UNEXPECTED_CONTENT_LENGTH HPE_INVALID_CONTENT_LENGTH HPE_INVALID_TRANSFER_ENCODING HPE_INVALID_EOF_STATE HPE_INVALID_METHOD HPE_INTERNAL ERR_VM_MODULE_STATUS ERR_VM_MODULE_ALREADY_LINKED ERR_VM_MODULE_CANNOT_CREATE_CACHED_DATA ERR_VM_MODULE_NOT_MODULE ERR_VM_MODULE_DIFFERENT_CONTEXT ERR_VM_MODULE_LINK_FAILURE ERR_VM_MODULE_CACHED_DATA_REJECTED ERR_VM_DYNAMIC_IMPORT_CALLBACK_MISSING HPE_INVALID_HEADER_TOKEN HPE_HEADER_OVERFLOW HPE_INVALID_VERSION HPE_LF_EXPECTED HPE_CHUNK_EXTENSIONS_OVERFLOW HPE_PAUSED_H2_UPGRADE HPE_CLOSED_CONNECTION HPE_INVALID_CHUNK_SIZE HPE_INVALID_CONSTANT ERR_SECRETS_NOT_FOUND ERR_SECRETS_ACCESS_DENIED ERR_SECRETS_PLATFORM_ERROR ERR_SECRETS_USER_CANCELED ERR_SECRETS_INTERACTION_NOT_ALLOWED ERR_SECRETS_AUTH_FAILED ERR_SECRETS_INTERACTION_REQUIRED ERR_WORKER_MESSAGING_ERRORED ERR_WORKER_MESSAGING_FAILED ERR_WORKER_MESSAGING_SAME_THREAD ERR_WORKER_MESSAGING_TIMEOUT ERR_POSTGRES_CONNECTION_FAILED ERR_MYSQL_CONNECTION_FAILED ERR_POSTGRES_CONNECTION_REFUSED ERR_MYSQL_CONNECTION_REFUSED ERR_HTTP2_GOAWAY_SESSION ERR_TLS_ALPN_CALLBACK_INVALID_RESULT ERR_PROXY_TUNNEL ERR_FS_CP_EEXIST ERR_FS_CP_SYMLINK_TO_SUBDIRECTORY ERR_DIR_CONCURRENT_OPERATION ERR_INVALID_BUFFER_SIZE ERR_TRACE_EVENTS_CATEGORY_REQUIRED ERR_TRACE_EVENTS_UNAVAILABLE ERR_TRAILING_JUNK_AFTER_STREAM_END ERR_SQLITE_ERROR ERR_HTTP2_INVALID_CONNECTION_HEADERS ERR_QUIC_CONNECTION_FAILED ERR_QUIC_ENDPOINT_CLOSED ERR_QUIC_OPEN_STREAM_FAILED ERR_QUIC_STREAM_ABORTED ERR_QUIC_STREAM_RESET ERR_QUIC_VERSION_NEGOTIATION_ERROR HPE_STRICT ERR_NOT_BUILDING_SNAPSHOT ERR_CANNOT_WATCH_SIGINT ERR_INSPECTOR_NOT_AVAILABLE ERR_INVALID_REPL_EVAL_CONFIG ERR_INVALID_REPL_INPUT ERR_INSPECTOR_ALREADY_ACTIVATED ERR_INSPECTOR_NOT_ACTIVE ERR_INSPECTOR_ALREADY_CONNECTED ERR_INSPECTOR_NOT_CONNECTED ERR_INSPECTOR_NOT_WORKER ERR_INSPECTOR_COMMAND ERR_REDIS_SERVER_ERROR ERR_FFI_CC_DISABLED HPE_INVALID_URL ERR_HTTP_SOCKET_ENCODING ERR_HTTP2_TOO_MANY_ORIGINS ERR_PATCH_DOES_NOT_APPLY ERR_WORKER_INIT_FAILED ERR_ZIP_ARCHIVE_TOO_LARGE ERR_ZIP_ENTRY_CORRUPT ERR_ZIP_ENTRY_NOT_FOUND ERR_ZIP_ENTRY_TOO_LARGE ERR_ZIP_INVALID_ARCHIVE ERR_ZIP_NOT_WRITABLE ERR_ZIP_UNSUPPORTED_FEATURE ERR_ZIP_INVALID_PASSWORD ERR_ZIP_MISSING_PASSWORD ERR_REQUIRE_ASYNC_MODULE".split(" ");
const pieces = {
  ERR_STREAM_DESTROYED: ["Cannot call ", " after a stream was destroyed"],
  ERR_METHOD_NOT_IMPLEMENTED: ["The ", " method is not implemented"],
  ERR_STREAM_ALREADY_FINISHED: ["Cannot call ", " after a stream was finished"],
  ERR_INVALID_STATE: ["Invalid state: ", ""],
  ERR_INVALID_STATE_TypeError: ["Invalid state: ", ""],
  ERR_INVALID_STATE_RangeError: ["Invalid state: ", ""],
  ERR_INVALID_PROTOCOL: ["Protocol \"", "\" not supported. Expected \"", "\""],
  ERR_INVALID_URL_SCHEME: ["The URL must be of scheme ", ""],
  ERR_BROTLI_INVALID_PARAM: ["", " is not a valid Brotli parameter"],
  ERR_BUFFER_TOO_LARGE: ["Cannot create a Buffer larger than ", " bytes"],
  ERR_INVALID_THIS: ["Value of \"this\" must be of type ", ""],
  ERR_TLS_INVALID_PROTOCOL_VERSION: ["", " is not a valid ", " TLS protocol version"],
  ERR_TLS_PROTOCOL_VERSION_CONFLICT: ["TLS protocol version ", " conflicts with secureProtocol ", ""],
  ERR_USE_AFTER_CLOSE: ["", " was closed"],
  ERR_INVALID_HTTP_TOKEN: ["", " must be a valid HTTP token [\"", "\"]"],
  ERR_HTTP2_INVALID_HEADER_VALUE: ["Invalid value \"", "\" for header \"", "\""],
  ERR_HTTP2_STATUS_INVALID: ["Invalid status code: ", ""],
  ERR_HTTP2_INVALID_PSEUDOHEADER: ["\"", "\" is an invalid pseudoheader or is used incorrectly"],
  ERR_HTTP2_STREAM_ERROR: ["Stream closed with error code ", ""],
  ERR_HTTP2_SESSION_ERROR: ["Session closed with error code ", ""],
  ERR_HTTP2_TOO_MANY_ORIGINS: ["The server sent more ORIGIN frames than the allowed number of ", ""],
  ERR_HTTP2_PAYLOAD_FORBIDDEN: ["Responses with ", " status must not have a payload"],
  ERR_HTTP2_INVALID_INFO_STATUS: ["Invalid informational status code: ", ""],
  ERR_HTTP2_UNSUPPORTED_PROTOCOL: ["protocol \"", "\" is unsupported."],
  ERR_HTTP_INVALID_HEADER_VALUE: ["Invalid value \"", "\" for header \"", "\""],
  ERR_HTTP_HEADERS_SENT: ["Cannot ", " headers after they are sent to the client"],
  ERR_UNESCAPED_CHARACTERS: ["", " contains unescaped characters"],
  ERR_HTTP_INVALID_STATUS_CODE: ["Invalid status code: ", ""],
  ERR_HTTP_CONTENT_LENGTH_MISMATCH: ["Response body's content-length of ", " byte(s) does not match the content-length of ", " byte(s) set in header"],
  ERR_CRYPTO_INVALID_KEY_OBJECT_TYPE: ["Invalid key object type ", ", expected ", "."],
  ERR_CRYPTO_INCOMPATIBLE_KEY: ["Incompatible ", ": ", ""],
  ERR_CHILD_PROCESS_IPC_REQUIRED: ["Forked processes must have an IPC channel, missing value 'ipc' in ", ""],
  ERR_INVALID_ASYNC_ID: ["Invalid ", " value: ", ""],
  ERR_ASYNC_TYPE: ["Invalid name for async \"type\": ", ""],
  ERR_ASYNC_CALLBACK: ["", " must be a function"],
  ERR_AMBIGUOUS_ARGUMENT: ["The \"", "\" argument is ambiguous. ", ""],
  ERR_INVALID_FD_TYPE: ["Unsupported fd type: ", ""],
  ERR_CHILD_PROCESS_STDIO_MAXBUFFER: ["", " maxBuffer length exceeded"],
  ERR_IP_BLOCKED: ["IP(", ") is blocked by net.BlockList"],
  ERR_VM_MODULE_STATUS: ["Module status ", ""],
  ERR_ZSTD_INVALID_PARAM: ["", " is not a valid zstd parameter"],
  ERR_INSPECTOR_COMMAND: ["Inspector error ", ""],
  ERR_ZIP_ARCHIVE_TOO_LARGE: ["ZIP archive structure exceeds the allowed size: ", ""],
  ERR_ZIP_ENTRY_NOT_FOUND: ["no such entry ", " in the archive"],
  ERR_ZIP_ENTRY_TOO_LARGE: ["ZIP entry exceeds the allowed size: ", ""],
  ERR_ZIP_INVALID_ARCHIVE: ["invalid ZIP archive: ", ""],
  ERR_ZIP_NOT_WRITABLE: ["this archive was not opened for writing"],
  ERR_ZIP_UNSUPPORTED_FEATURE: ["unsupported ZIP feature: ", ""],
};
const fixed = {
  ERR_IPC_DISCONNECTED: "IPC channel is already disconnected",
  ERR_SERVER_NOT_RUNNING: "Server is not running.",
  ERR_IPC_CHANNEL_CLOSED: "Channel closed",
  ERR_SOCKET_BAD_TYPE: "Bad socket type specified. Valid types are: udp4, udp6",
  ERR_ZLIB_INITIALIZATION_FAILED: "Initialization failed",
  ERR_IPC_ONE_PIPE: "Child process can have only one IPC pipe",
  ERR_SOCKET_ALREADY_BOUND: "Socket is already bound",
  ERR_SOCKET_BAD_BUFFER_SIZE: "Buffer size must be a positive integer",
  ERR_SOCKET_DGRAM_IS_CONNECTED: "Already connected",
  ERR_SOCKET_DGRAM_NOT_CONNECTED: "Not connected",
  ERR_SOCKET_DGRAM_NOT_RUNNING: "Not running",
  ERR_INVALID_CURSOR_POS: "Cannot set cursor row without setting its column",
  ERR_SCRIPT_EXECUTION_INTERRUPTED: "Script execution was interrupted by `SIGINT`",
  ERR_INVALID_HANDLE_TYPE: "This handle type cannot be sent",
  ERR_MULTIPLE_CALLBACK: "Callback called multiple times",
  ERR_STREAM_PREMATURE_CLOSE: "Premature close",
  ERR_STREAM_NULL_VALUES: "May not write null values to stream",
  ERR_STREAM_CANNOT_PIPE: "Cannot pipe, not readable",
  ERR_STREAM_WRITE_AFTER_END: "write after end",
  ERR_STREAM_UNSHIFT_AFTER_END_EVENT: "stream.unshift() after end event",
  ERR_STREAM_PUSH_AFTER_EOF: "stream.push() after EOF",
  ERR_TRAILING_JUNK_AFTER_STREAM_END: "Trailing junk found after the end of the compressed stream",
  ERR_STREAM_UNABLE_TO_PIPE: "Cannot pipe to a closed or destroyed stream",
  ERR_ILLEGAL_CONSTRUCTOR: "Illegal constructor",
  ERR_DIR_CLOSED: "Directory handle was closed",
  ERR_INSPECTOR_NOT_ACTIVE: "Inspector is not active",
  ERR_INSPECTOR_ALREADY_CONNECTED: "The inspector session is already connected",
  ERR_INSPECTOR_NOT_CONNECTED: "Session is not connected",
  ERR_INSPECTOR_NOT_WORKER: "Current thread is not a worker",
  ERR_SERVER_ALREADY_LISTEN: "Listen method has been called more than once without closing.",
  ERR_SOCKET_CLOSED: "Socket is closed",
  ERR_SOCKET_CLOSED_BEFORE_CONNECTION: "Socket closed before the connection was established",
  ERR_TLS_RENEGOTIATION_DISABLED: "TLS session renegotiation disabled for this socket",
  ERR_TLS_PSK_SET_IDENTITY_HINT_FAILED: "Failed to set PSK identity hint",
  ERR_TLS_RENEGOTIATION_UNSUPPORTED: "TLS session renegotiation is unsupported by this TLS implementation",
  ERR_UNAVAILABLE_DURING_EXIT: "Cannot call function in process exit handler",
  ERR_TLS_CERT_ALTNAME_FORMAT: "Invalid subject alternative name string",
  ERR_TLS_REQUIRED_SERVER_NAME: "\"servername\" is required parameter for Server.addContext",
  ERR_TLS_SNI_FROM_SERVER: "Cannot issue SNI from a TLS server-side socket",
  ERR_TLS_INVALID_STATE: "TLS socket connection must be securely established",
  ERR_INVALID_URI: "URI malformed",
  ERR_HTTP2_PSEUDOHEADER_NOT_ALLOWED: "Cannot set HTTP/2 pseudo-headers",
  ERR_HTTP2_INFO_STATUS_NOT_ALLOWED: "Informational status codes cannot be used",
  ERR_HTTP2_HEADERS_SENT: "Response has already been initiated.",
  ERR_HTTP2_INVALID_STREAM: "The stream has been destroyed",
  ERR_HTTP2_NO_SOCKET_MANIPULATION: "HTTP/2 sockets should not be directly manipulated (e.g. read and written)",
  ERR_HTTP2_SOCKET_UNBOUND: "The socket has been disconnected from the Http2Session",
  ERR_HTTP2_MAX_PENDING_SETTINGS_ACK: "Maximum number of pending settings acknowledgements",
  ERR_HTTP2_INVALID_SESSION: "The session has been destroyed",
  ERR_HTTP2_TRAILERS_ALREADY_SENT: "Trailing headers have already been sent",
  ERR_HTTP2_TRAILERS_NOT_READY: "Trailing headers cannot be sent until after the wantTrailers event is emitted",
  ERR_HTTP2_SEND_FILE: "Directories cannot be sent",
  ERR_HTTP2_SEND_FILE_NOSEEK: "Offset or length can only be specified for regular files",
  ERR_HTTP2_PUSH_DISABLED: "HTTP/2 client has disabled push streams",
  ERR_HTTP2_HEADERS_AFTER_RESPOND: "Cannot specify additional headers after response initiated",
  ERR_HTTP2_STATUS_101: "HTTP status code 101 (Switching Protocols) is forbidden in HTTP/2",
  ERR_HTTP2_ALTSVC_INVALID_ORIGIN: "HTTP/2 ALTSVC frames require a valid origin",
  ERR_HTTP2_INVALID_ORIGIN: "HTTP/2 ORIGIN frames require a valid origin",
  ERR_HTTP2_ALTSVC_LENGTH: "HTTP/2 ALTSVC frames are limited to 16382 bytes",
  ERR_HTTP2_PING_LENGTH: "HTTP2 ping payload must be 8 bytes",
  ERR_HTTP2_OUT_OF_STREAMS: "No stream ID is available because maximum stream ID has been reached",
  ERR_HTTP2_GOAWAY_SESSION: "New streams cannot be created after receiving a GOAWAY",
  ERR_HTTP_BODY_NOT_ALLOWED: "Adding content for this request method or response status is not allowed.",
  ERR_HTTP_TRAILER_INVALID: "Trailers are invalid with this transfer encoding",
  ERR_HTTP_SOCKET_ASSIGNED: "ServerResponse has an already assigned socket",
  ERR_HTTP_SOCKET_ENCODING: "Changing the socket encoding is not allowed per RFC7230 Section 3.",
  ERR_STREAM_RELEASE_LOCK: "Stream reader cancelled via releaseLock()",
  ERR_SOCKET_CONNECTION_TIMEOUT: "Socket connection timeout",
  ERR_TLS_HANDSHAKE_TIMEOUT: "TLS handshake timeout",
  ERR_VM_MODULE_ALREADY_LINKED: "Module has already been linked",
  ERR_VM_MODULE_CANNOT_CREATE_CACHED_DATA: "Cached data cannot be created for a module which has been evaluated",
  ERR_VM_MODULE_NOT_MODULE: "Provided module is not an instance of Module",
  ERR_VM_MODULE_DIFFERENT_CONTEXT: "Linked modules must use the same context",
  ERR_VM_DYNAMIC_IMPORT_CALLBACK_MISSING: "A dynamic import callback was not specified.",
  ERR_TLS_ALPN_CALLBACK_WITH_PROTOCOLS: "The ALPNCallback and ALPNProtocols TLS options are mutually exclusive",
  ERR_HTTP2_TOO_MANY_CUSTOM_SETTINGS: "Number of custom settings exceeds MAX_ADDITIONAL_SETTINGS",
  ERR_HTTP2_CONNECT_AUTHORITY: ":authority header is required for CONNECT requests",
  ERR_HTTP2_CONNECT_SCHEME: "The :scheme header is forbidden for CONNECT requests",
  ERR_HTTP2_CONNECT_PATH: "The :path header is forbidden for CONNECT requests",
  ERR_HTTP2_TOO_MANY_INVALID_FRAMES: "Too many invalid HTTP/2 frames",
  ERR_HTTP2_PING_CANCEL: "HTTP2 ping cancelled",
  ERR_STREAM_ITER_MISSING_FLAG: "The stream/iter API requires the --experimental-stream-iter flag",
};
const received = N.received = v => {
  if (v == null) return String(v);
  switch (typeof v) {
    case "number": case "boolean": return "type " + typeof v + " (" + v + ")";
    case "bigint": return "type bigint (" + v + "n)";
    case "symbol": return "type symbol (" + v.toString() + ")";
    case "function": return "function " + v.name;
    case "string": { const s = v.length > 28 ? v.slice(0, 25) + "..." : v; return v.includes("'") ? "type string (\"" + s.replaceAll("\"", "\\\"") + "\")" : "type string ('" + s + "')"; }
  }
  const c = v.constructor;
  return c ? "an instance of " + c.name : N.inspect(v, { depth: -1 });
};
const list = a => a.length < 3 ? a.join(" or ") : a.slice(0, -1).join(", ") + ", or " + a[a.length - 1];
const parameter = n => (n = String(n)).endsWith(" argument") ? n : "\"" + n + "\" " + (n.includes(".") ? "property" : "argument");
const primitive = new Set(["string", "function", "number", "object", "Function", "Object", "boolean", "bigint", "symbol"]);
const grouped = n => { let s = String(n), r = ""; const neg = s[0] === "-" ? 1 : 0; let i = s.length; for (; i >= neg + 4; i -= 3) r = "_" + s.slice(i - 3, i) + r; return s.slice(0, i) + r; };
const message = {
  ERR_INVALID_ARG_TYPE(name, want, v) {
    let m = "The " + parameter(name) + " must be ";
    if (!Array.isArray(want)) {
      want = String(want);
      if (want.includes(" ") && !want.includes(", ") && !want.includes(" or ")) { if (/[A-Z]/.test(want)) m += "an "; } else m += "of type ";
      return m + want + ". Received " + received(v);
    }
    const types = [], cls = [], other = [];
    for (const w of want) if (primitive.has(w)) types.push(w.toLowerCase()); else if (/^[A-Z][A-Za-z0-9]*$/.test(w)) cls.push(w); else other.push(w);
    if (cls.length) { const i = types.indexOf("object"); if (i >= 0) { types.splice(i, 1); cls.push("Object"); } }
    if (types.length) { m += (types.length > 1 ? "one of type " : "of type ") + list(types); if (cls.length || other.length) m += " or "; }
    if (cls.length) { m += "an instance of " + list(cls); if (other.length) m += " or "; }
    if (other.length > 1) m += "one of " + list(other); else if (other.length) m += (other[0].toLowerCase() !== other[0] ? "an " : "") + other[0];
    return m + ". Received " + received(v);
  },
  ERR_INVALID_ARG_VALUE(name, v, why = "is invalid") { let s = N.nodeInspect(v); if (s.length > 128) s = s.slice(0, 128) + "..."; return "The " + (String(name).includes(".") ? "property" : "argument") + " '" + name + "' " + why + ". Received " + s; },
  ERR_OUT_OF_RANGE(name, range, v) { return "The value of \"" + name + "\" is out of range. It must be " + range + ". Received " + (Number.isInteger(v) && Math.abs(v) > 2 ** 32 ? grouped(v) : typeof v === "bigint" ? (v > 2n ** 32n || v < -(2n ** 32n) ? grouped(v) : v) + "n" : N.nodeInspect(v)); },
  ERR_MISSING_ARGS(...a) { if (a.length === 1) return Array.isArray(a[0]) ? "The " + a[0].map(x => "\"" + x + "\" ").join("or ") + "argument must be specified" : "The \"" + a[0] + "\" argument must be specified"; if (a.length === 2) return "The \"" + a[0] + "\" and \"" + a[1] + "\" arguments must be specified"; return "The " + a.map((x, i) => (i === a.length - 1 ? "and " : "") + "\"" + x + "\"" + (i === a.length - 1 ? " " : ", ")).join("") + "arguments must be specified"; },
  ERR_INVALID_RETURN_VALUE: (want, name, v) => "Expected " + want + " to be returned from the \"" + name + "\" function but got " + received(v) + ".",
  ERR_INVALID_IP_ADDRESS: a => "Invalid IP address: " + a,
  ERR_OPERATION_FAILED: a => "Operation failed: " + String(a),
  ERR_UNKNOWN_ENCODING: a => "Unknown encoding: " + String(a),
  ERR_INVALID_MIME_SYNTAX: (what, s, i) => "The MIME syntax for a " + what + " in " + JSON.stringify(s) + " is invalid" + (i !== -1 ? " at " + i : ""),
  ERR_UNHANDLED_ERROR: a => a === undefined ? "Unhandled error." : "Unhandled error. (" + a + ")",
  ERR_BUFFER_OUT_OF_BOUNDS: a => a === undefined ? "Attempt to access memory outside buffer bounds" : "\"" + a + "\" is outside of buffer bounds",
  ERR_INVALID_CHAR: (a, b) => "Invalid character in " + a + (b !== undefined ? " [\"" + b + "\"]" : ""),
  ERR_INVALID_ADDRESS_FAMILY: (a, h, p) => "Invalid address family: " + a + " " + h + ":" + p,
  ERR_TLS_CERT_ALTNAME_INVALID: a => "Hostname/IP does not match certificate's altnames: " + a,
  ERR_INSPECTOR_ALREADY_ACTIVATED: a => typeof a === "string" ? a : "Inspector is already activated. Close it with inspector.close() before activating it again.",
  ERR_SSL_NO_CIPHER_MATCH: () => "No cipher match",
  ERR_INVALID_URL: () => "Invalid URL",
};
const extra = {
  ERR_INVALID_ADDRESS_FAMILY(e, a, h, p) { e.host = h; e.port = p; },
  ERR_TLS_CERT_ALTNAME_INVALID(e, a, b, c) { e.reason = a; e.host = b; e.cert = c; },
  ERR_INVALID_URL(e, a, b) { e.input = a; if (b != null) e.base = b; },
  ERR_VM_MODULE_LINK_FAILURE(e, m, c) { e.cause = c; },
  ERR_SSL_NO_CIPHER_MATCH(e) { e.reason = "no cipher match"; e.library = "SSL routines"; },
};
const errorOf = (code, C, a) => {
  const p = pieces[code];
  let m;
  if (message[code]) m = message[code](...a);
  else if (fixed[code] !== undefined) m = fixed[code];
  else if (p) { m = p[0]; for (let i = 1; i < p.length; i++) m += a[i - 1] + p[i]; }
  else m = String(a[0]);
  const e = N.coded(C, code, m, names[code]);
  extra[code]?.(e, ...a);
  return e;
};
N.codeError = (code, ...a) => errorOf(code, typeErrors.has(code) ? TypeError : rangeErrors.has(code) ? RangeError : otherErrors[code] ?? Error, a);
for (const code of codes) I["$" + code] = (...a) => N.codeError(code, ...a);
for (const [code, name, C] of [["ERR_HTTP2_INVALID_SETTING_VALUE", "RangeError", RangeError], ["ERR_INVALID_ARG_VALUE", "RangeError", RangeError], ["ERR_INVALID_STATE", "TypeError", TypeError], ["ERR_INVALID_STATE", "RangeError", RangeError]]) { I["$" + code + "_" + name] = (...a) => errorOf(code, C, a); }
I.$makeAbortError = (m, o) => { if (m !== undefined && typeof m !== "string") throw N.codeError("ERR_INVALID_ARG_TYPE", "message", "string", m); const e = o === undefined ? new Error(m ?? "The operation was aborted") : new Error(m ?? "The operation was aborted", o); N.define(e, "name", { value: "AbortError", writable: true, configurable: true, enumerable: false }); e.code = "ABORT_ERR"; return e; };
I.$makeTypeError = m => new TypeError(m);
I.$throwTypeError = m => { throw new TypeError(m); };
I.$throwRangeError = m => { throw new RangeError(m); };

// ---- questions about a value
const PROMISE = 11, MAP = 9, SET = 10, REGEXP = 15, ERROR = 3, VIEW = 21;    // the classes of jsval.cx
const cls = N.cls, object = v => typeof v === "object" ? v !== null : typeof v === "function";
I.$isCallable = v => typeof v === "function";
I.$isObject = object;
I.$isArray = I.$isJSArray = Array.isArray;
I.$isUndefinedOrNull = v => v == null;
I.$isPromise = v => object(v) && cls(v) === PROMISE;
I.$isMap = v => object(v) && cls(v) === MAP;
I.$isSet = v => object(v) && cls(v) === SET;
I.$isRegExpObject = v => object(v) && cls(v) === REGEXP;
I.$isProxyObject = v => object(v) && N.proxied(v, 0) !== undefined;
I.$isTypedArrayView = v => ArrayBuffer.isView(v) && cls(v) !== VIEW;
I.$isFinite = isFinite;
I.$proxyFieldTarget = 0; I.$proxyFieldHandler = 1;
I.$getProxyInternalField = (p, i) => N.proxied(p, i);
I.$toLength = v => { v = Math.trunc(Number(v)) || 0; return v <= 0 ? 0 : Math.min(v, Number.MAX_SAFE_INTEGER); };
I.$min = Math.min;
I.$newArrayWithSize = n => new Array(n);
I.$arrayPush = (a, v) => { a[a.length] = v; return a.length; };
I.$getByIdDirect = (o, k) => O.hasOwn(o, k) ? o[k] : undefined;
I.$putByIdDirectPrivate = (o, k, v) => { N.define(o, "$" + k, { value: v, writable: true, configurable: true, enumerable: false }); };
I.$getByIdDirectPrivate = (o, k) => o["$" + k];
I.$putByValDirect = (o, k, v) => { N.define(o, k, { value: v, writable: true, configurable: true, enumerable: true }); };
I.$toClass = (f, name, base) => { if (base) { const p = O.create(base.prototype); N.define(p, "constructor", { value: f, writable: true, configurable: true, enumerable: false }); for (const k of Reflect.ownKeys(f.prototype)) if (k !== "constructor") N.define(p, k, O.getOwnPropertyDescriptor(f.prototype, k)); f.prototype = p; O.setPrototypeOf(f, base); } N.define(f, "name", { value: name, configurable: true, enumerable: false, writable: false }); return f; };
for (const k of ["Array", "Object", "Map", "Promise"]) I["$" + k] = G[k];
for (const k of ["Buffer"]) N.define(I, "$" + k, { get: () => G[k] });
for (const [k, test] of [["ReadableStream", 1], ["WritableStream", 1], ["TransformStream", 1], ["Blob", 1]]) I["$inherits" + k] = v => object(v) && typeof G[k] === "function" && v instanceof G[k];

// ---- promises from outside
const open = new WeakMap();
I.$newPromise = () => { let f; const p = new Promise((a, b) => { f = [a, b]; }); open.set(p, f); return p; };
const settle = i => (p, v) => { const f = open.get(p); if (f) { open.delete(p); f[i](v); } };
I.$resolvePromise = I.$resolvePromiseWithFirstResolvingFunctionCallCheck = I.$fulfillPromise = settle(0);
I.$rejectPromise = I.$rejectPromiseWithFirstResolvingFunctionCallCheck = settle(1);
I.$pokePromiseAsHandled = p => { N.seen(p); };
I.$peekPromiseStatus = p => N.promiseState(p)[0];
I.$peekPromiseSettledValue = p => N.promiseState(p)[1];
I.$isPromisePending = p => N.promiseState(p)[0] === 0;

// ---- the rest
const inner = new WeakMap();
I.$asyncContext = { __proto__: null };
I.$getInternalField = (o, i) => o === I.$asyncContext ? N.context() : inner.get(o)?.[i];
I.$putInternalField = (o, i, v) => { if (o === I.$asyncContext) { N.context(v); return; } let a = inner.get(o); if (!a) inner.set(o, a = []); a[i] = v; };
N.fieldTuple = () => { const t = []; inner.set(t, t); return t; };    // its fields are its elements, which native code can set
I.$debug = () => {};
I.$assert = () => {};
I.$requireMap = new Map();
I.$bunNativePtr = Symbol("bunNativePtr");
N.bindingConstants = I.$processBindingConstants = { get os() { return N.builtin("os").constants; }, get fs() { return N.builtin("fs").constants; }, get crypto() { return N.consts().crypto; }, get zlib() { return N.consts().zlib; }, trace: {} };
for (const [k, v] of O.entries({ IS_BUN_DEVELOPMENT: false, CAN_LOAD_CODE_AT_RUN_TIME: true, CAN_LOAD_ADDONS_AT_RUN_TIME: true, CAN_BE_CLUSTER_WORKER: true, CAN_REPLACE_BUILT_INS: true, CAN_REPLACE_BUILT_IN_FUNCTIONS: true, CAN_REPLACE_PROTOTYPE_FUNCTIONS: true, PROCESS_REACHES_CODE_ON_ITS_PROTOTYPES: true, WARNINGS_LOAD_NODE_EVENTS: true, CAN_LOAD_NODE_PATH: true, IS_COMPILED_AHEAD_OF_TIME: false })) I[k] = v;
I.notImplementedIssue = (n, what) => new TypeError(what + " is not implemented yet. See https://github.com/oven-sh/bun/issues/" + n);
I.notImplementedIssueFn = (n, what) => () => { throw I.notImplementedIssue(n, what); };

// ---- functions that are native in Bun, by "file:name"; one that is missing says so when it is called
const natives = N.natives = N.load("bind")(N, G);
const native = (file, name) => { const f = natives[file + ":" + name]; if (f !== undefined) return f; const g = function () { throw new Error("cxbun: " + name + " (" + file + ") is not there yet"); }; N.define(g, "name", { value: name, configurable: true }); return g; };
I.$newCppFunction = I.$newRustFunction = I.$bindgen = (file, name) => native(file, name);
I.$Array = N.Array;
I.$cpp = I.$rust = (file, name) => native(file, name)();

// ---- the modules. Those in `ours` are written for cxbun; every other name is a file of src/js.
const have = new Map();
const load = N.up = name => {
  if (have.has(name)) return have.get(name).exports;
  const m = { exports: undefined };
  have.set(name, m);
  const meta = O.create(I);
  meta.require = need;
  const ns = N.upText(name, meta);
  if (name === "bun:sql") O.defineProperty(ns.SQL ?? ns.default.SQL, "prototype", { writable: false, configurable: false });    // a builtin function has none until the file gives it one
  return m.exports = O.hasOwn(ns, "default") ? ns.default : ns;
};
const need = name => { if (name[0] === ".") name = name.replace(/^(\.\.?\/)+/, "").replace(/^bun\/(.*)\.ts$/, "bun:$1"); const v = name.startsWith("internal/") || name.startsWith("internal:") ? undefined : N.builtin(name); return v !== undefined ? v : load(name); };
return I;
