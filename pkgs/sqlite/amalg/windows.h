/* windows.h -- the Win32 declarations that os_win.c, the Windows file layer inside sqlite3.c, uses, for
 * cx, which has no <windows.h>. sqlite3.c includes "windows.h" and so finds this file beside it; another
 * compiler is sent on to its own.
 * os_win.c keeps the address of each function in a table. Tape cannot take the address of an import, so
 * each one has a function of its own here. */
#ifndef __UNISA__
#include_next <windows.h>
#elif !defined CX_SQLITE_WINDOWS_H
#define CX_SQLITE_WINDOWS_H
#define WINAPI
#define CONST const
#define VOID void
#define TRUE 1
#define FALSE 0
typedef int BOOL, *LPBOOL;
typedef unsigned char BYTE;
typedef unsigned short WORD, WCHAR, *LPWSTR;
typedef const unsigned short *LPCWSTR;
typedef unsigned int DWORD, UINT, ULONG, *LPDWORD, *LPUINT;
typedef int LONG;
typedef unsigned long long SIZE_T, ULONGLONG, ULONG_PTR, DWORD_PTR;
typedef long long LONGLONG;
typedef char *LPSTR;
typedef const char *LPCSTR;
typedef void *LPVOID, *HANDLE, *HMODULE, *HLOCAL, *HINSTANCE, *LPSECURITY_ATTRIBUTES, *PSECURITY_ATTRIBUTES;
typedef const void *LPCVOID;
typedef HANDLE *LPHANDLE;
typedef long long (*FARPROC)(void);
typedef struct { DWORD dwLowDateTime, dwHighDateTime; } FILETIME, *LPFILETIME;
typedef union { struct { DWORD LowPart; LONG HighPart; } u; struct { DWORD LowPart; LONG HighPart; }; LONGLONG QuadPart; } LARGE_INTEGER, *PLARGE_INTEGER;
typedef struct { ULONG_PTR Internal, InternalHigh; DWORD Offset, OffsetHigh; HANDLE hEvent; } OVERLAPPED, *LPOVERLAPPED;
typedef struct { DWORD dwOemId, dwPageSize; LPVOID lpMinimumApplicationAddress, lpMaximumApplicationAddress; DWORD_PTR dwActiveProcessorMask;
                 DWORD dwNumberOfProcessors, dwProcessorType, dwAllocationGranularity; WORD wProcessorLevel, wProcessorRevision; } SYSTEM_INFO, *LPSYSTEM_INFO;
typedef struct { WORD wYear, wMonth, wDayOfWeek, wDay, wHour, wMinute, wSecond, wMilliseconds; } SYSTEMTIME, *LPSYSTEMTIME;
typedef enum { GetFileExInfoStandard } GET_FILEEX_INFO_LEVELS;
typedef struct { DWORD dwFileAttributes; FILETIME ftCreationTime, ftLastAccessTime, ftLastWriteTime; DWORD nFileSizeHigh, nFileSizeLow; } WIN32_FILE_ATTRIBUTE_DATA;
#define INVALID_HANDLE_VALUE ((HANDLE)(long long)-1)
#define INVALID_FILE_ATTRIBUTES 0xFFFFFFFFu
#define INVALID_SET_FILE_POINTER 0xFFFFFFFFu
#define MAX_PATH 260
#define CP_ACP 0
#define CP_OEMCP 1
#define CP_UTF8 65001
#define NO_ERROR 0
#define ERROR_SUCCESS 0
#define ERROR_FILE_NOT_FOUND 2
#define ERROR_PATH_NOT_FOUND 3
#define ERROR_ACCESS_DENIED 5
#define ERROR_INVALID_HANDLE 6
#define ERROR_NOT_SUPPORTED 50
#define ERROR_SHARING_VIOLATION 32
#define ERROR_LOCK_VIOLATION 33
#define ERROR_HANDLE_EOF 38
#define ERROR_HANDLE_DISK_FULL 39
#define ERROR_NETNAME_DELETED 64
#define ERROR_DEV_NOT_EXIST 55
#define ERROR_SEM_TIMEOUT 121
#define ERROR_NETWORK_UNREACHABLE 1231
#define ERROR_DISK_FULL 112
#define ERROR_NOT_LOCKED 158
#define ERROR_IO_PENDING 997
#define ERROR_USER_MAPPED_FILE 1224
#define ERROR_DELETE_PENDING 303
#define ERROR_BAD_NETPATH 53
#define ERROR_NO_MORE_FILES 18
#define ERROR_WRITE_PROTECT 19
#define GENERIC_READ 0x80000000u
#define GENERIC_WRITE 0x40000000u
#define FILE_SHARE_READ 1
#define FILE_SHARE_WRITE 2
#define FILE_SHARE_DELETE 4
#define CREATE_NEW 1
#define CREATE_ALWAYS 2
#define OPEN_EXISTING 3
#define OPEN_ALWAYS 4
#define TRUNCATE_EXISTING 5
#define FILE_ATTRIBUTE_READONLY 1
#define FILE_ATTRIBUTE_HIDDEN 2
#define FILE_ATTRIBUTE_SYSTEM 4
#define FILE_ATTRIBUTE_DIRECTORY 16
#define FILE_ATTRIBUTE_NORMAL 128
#define FILE_ATTRIBUTE_TEMPORARY 256
#define FILE_FLAG_DELETE_ON_CLOSE 0x04000000u
#define FILE_FLAG_RANDOM_ACCESS 0x10000000u
#define FILE_FLAG_OVERLAPPED 0x40000000u
#define FILE_BEGIN 0
#define FILE_CURRENT 1
#define FILE_END 2
#define LOCKFILE_FAIL_IMMEDIATELY 1
#define LOCKFILE_EXCLUSIVE_LOCK 2
#define FORMAT_MESSAGE_ALLOCATE_BUFFER 0x100
#define FORMAT_MESSAGE_IGNORE_INSERTS 0x200
#define FORMAT_MESSAGE_FROM_SYSTEM 0x1000
#define INFINITE 0xFFFFFFFFu
#define WAIT_OBJECT_0 0
#define WAIT_TIMEOUT 258
#define WAIT_FAILED 0xFFFFFFFFu
#define WAIT_IO_COMPLETION 0xC0
#define HEAP_ZERO_MEMORY 8
#define PAGE_READONLY 2
#define PAGE_READWRITE 4
#define FILE_MAP_WRITE 2
#define FILE_MAP_READ 4
#define VER_PLATFORM_WIN32_NT 2
#define DRIVE_REMOTE 4
extern BOOL AreFileApisANSI(void);
static BOOL cxw_AreFileApisANSI(void) { return AreFileApisANSI(); }
#define AreFileApisANSI cxw_AreFileApisANSI
extern BOOL CancelIo(HANDLE);
static BOOL cxw_CancelIo(HANDLE a0) { return CancelIo(a0); }
#define CancelIo cxw_CancelIo
extern BOOL CloseHandle(HANDLE);
static BOOL cxw_CloseHandle(HANDLE a0) { return CloseHandle(a0); }
#define CloseHandle cxw_CloseHandle
extern HANDLE CreateFileMappingW(HANDLE, LPSECURITY_ATTRIBUTES, DWORD, DWORD, DWORD, LPCWSTR);
static HANDLE cxw_CreateFileMappingW(HANDLE a0, LPSECURITY_ATTRIBUTES a1, DWORD a2, DWORD a3, DWORD a4, LPCWSTR a5) { return CreateFileMappingW(a0, a1, a2, a3, a4, a5); }
#define CreateFileMappingW cxw_CreateFileMappingW
extern HANDLE CreateFileW(LPCWSTR, DWORD, DWORD, LPSECURITY_ATTRIBUTES, DWORD, DWORD, HANDLE);
static HANDLE cxw_CreateFileW(LPCWSTR a0, DWORD a1, DWORD a2, LPSECURITY_ATTRIBUTES a3, DWORD a4, DWORD a5, HANDLE a6) { return CreateFileW(a0, a1, a2, a3, a4, a5, a6); }
#define CreateFileW cxw_CreateFileW
extern BOOL DeleteFileW(LPCWSTR);
static BOOL cxw_DeleteFileW(LPCWSTR a0) { return DeleteFileW(a0); }
#define DeleteFileW cxw_DeleteFileW
extern BOOL FlushFileBuffers(HANDLE);
static BOOL cxw_FlushFileBuffers(HANDLE a0) { return FlushFileBuffers(a0); }
#define FlushFileBuffers cxw_FlushFileBuffers
extern DWORD FormatMessageW(DWORD, LPCVOID, DWORD, DWORD, LPWSTR, DWORD, void*);
static DWORD cxw_FormatMessageW(DWORD a0, LPCVOID a1, DWORD a2, DWORD a3, LPWSTR a4, DWORD a5, void* a6) { return FormatMessageW(a0, a1, a2, a3, a4, a5, a6); }
#define FormatMessageW cxw_FormatMessageW
extern DWORD GetCurrentProcessId(void);
static DWORD cxw_GetCurrentProcessId(void) { return GetCurrentProcessId(); }
#define GetCurrentProcessId cxw_GetCurrentProcessId
extern DWORD GetFileAttributesW(LPCWSTR);
static DWORD cxw_GetFileAttributesW(LPCWSTR a0) { return GetFileAttributesW(a0); }
#define GetFileAttributesW cxw_GetFileAttributesW
extern BOOL GetFileAttributesExW(LPCWSTR, GET_FILEEX_INFO_LEVELS, LPVOID);
static BOOL cxw_GetFileAttributesExW(LPCWSTR a0, GET_FILEEX_INFO_LEVELS a1, LPVOID a2) { return GetFileAttributesExW(a0, a1, a2); }
#define GetFileAttributesExW cxw_GetFileAttributesExW
extern BOOL GetFileSizeEx(HANDLE, LARGE_INTEGER*);
static BOOL cxw_GetFileSizeEx(HANDLE a0, LARGE_INTEGER* a1) { return GetFileSizeEx(a0, a1); }
#define GetFileSizeEx cxw_GetFileSizeEx
extern DWORD GetFullPathNameW(LPCWSTR, DWORD, LPWSTR, LPWSTR*);
static DWORD cxw_GetFullPathNameW(LPCWSTR a0, DWORD a1, LPWSTR a2, LPWSTR* a3) { return GetFullPathNameW(a0, a1, a2, a3); }
#define GetFullPathNameW cxw_GetFullPathNameW
static DWORD cxw_GetLastError(void) { return GetLastError(); }
#define GetLastError cxw_GetLastError
extern HANDLE GetProcessHeap(void);
static HANDLE cxw_GetProcessHeap(void) { return GetProcessHeap(); }
#define GetProcessHeap cxw_GetProcessHeap
extern void GetSystemInfo(LPSYSTEM_INFO);
static void cxw_GetSystemInfo(LPSYSTEM_INFO a0) { GetSystemInfo(a0); }
#define GetSystemInfo cxw_GetSystemInfo
extern void GetSystemTimeAsFileTime(LPFILETIME);
static void cxw_GetSystemTimeAsFileTime(LPFILETIME a0) { GetSystemTimeAsFileTime(a0); }
#define GetSystemTimeAsFileTime cxw_GetSystemTimeAsFileTime
extern DWORD GetTempPathW(DWORD, LPWSTR);
static DWORD cxw_GetTempPathW(DWORD a0, LPWSTR a1) { return GetTempPathW(a0, a1); }
#define GetTempPathW cxw_GetTempPathW
extern ULONGLONG GetTickCount64(void);
static ULONGLONG cxw_GetTickCount64(void) { return GetTickCount64(); }
#define GetTickCount64 cxw_GetTickCount64
extern LPVOID HeapAlloc(HANDLE, DWORD, SIZE_T);
static LPVOID cxw_HeapAlloc(HANDLE a0, DWORD a1, SIZE_T a2) { return HeapAlloc(a0, a1, a2); }
#define HeapAlloc cxw_HeapAlloc
extern UINT HeapCompact(HANDLE, DWORD);
static UINT cxw_HeapCompact(HANDLE a0, DWORD a1) { return HeapCompact(a0, a1); }
#define HeapCompact cxw_HeapCompact
extern HANDLE HeapCreate(DWORD, SIZE_T, SIZE_T);
static HANDLE cxw_HeapCreate(DWORD a0, SIZE_T a1, SIZE_T a2) { return HeapCreate(a0, a1, a2); }
#define HeapCreate cxw_HeapCreate
extern BOOL HeapDestroy(HANDLE);
static BOOL cxw_HeapDestroy(HANDLE a0) { return HeapDestroy(a0); }
#define HeapDestroy cxw_HeapDestroy
extern BOOL HeapFree(HANDLE, DWORD, LPVOID);
static BOOL cxw_HeapFree(HANDLE a0, DWORD a1, LPVOID a2) { return HeapFree(a0, a1, a2); }
#define HeapFree cxw_HeapFree
extern LPVOID HeapReAlloc(HANDLE, DWORD, LPVOID, SIZE_T);
static LPVOID cxw_HeapReAlloc(HANDLE a0, DWORD a1, LPVOID a2, SIZE_T a3) { return HeapReAlloc(a0, a1, a2, a3); }
#define HeapReAlloc cxw_HeapReAlloc
extern SIZE_T HeapSize(HANDLE, DWORD, LPCVOID);
static SIZE_T cxw_HeapSize(HANDLE a0, DWORD a1, LPCVOID a2) { return HeapSize(a0, a1, a2); }
#define HeapSize cxw_HeapSize
extern BOOL HeapValidate(HANDLE, DWORD, LPCVOID);
static BOOL cxw_HeapValidate(HANDLE a0, DWORD a1, LPCVOID a2) { return HeapValidate(a0, a1, a2); }
#define HeapValidate cxw_HeapValidate
extern HLOCAL LocalFree(HLOCAL);
static HLOCAL cxw_LocalFree(HLOCAL a0) { return LocalFree(a0); }
#define LocalFree cxw_LocalFree
extern BOOL LockFileEx(HANDLE, DWORD, DWORD, DWORD, DWORD, LPOVERLAPPED);
static BOOL cxw_LockFileEx(HANDLE a0, DWORD a1, DWORD a2, DWORD a3, DWORD a4, LPOVERLAPPED a5) { return LockFileEx(a0, a1, a2, a3, a4, a5); }
#define LockFileEx cxw_LockFileEx
extern BOOL GetOverlappedResult(HANDLE, LPOVERLAPPED, LPDWORD, BOOL);
static BOOL cxw_GetOverlappedResult(HANDLE a0, LPOVERLAPPED a1, LPDWORD a2, BOOL a3) { return GetOverlappedResult(a0, a1, a2, a3); }
#define GetOverlappedResult cxw_GetOverlappedResult
extern int MultiByteToWideChar(UINT, DWORD, LPCSTR, int, LPWSTR, int);
static int cxw_MultiByteToWideChar(UINT a0, DWORD a1, LPCSTR a2, int a3, LPWSTR a4, int a5) { return MultiByteToWideChar(a0, a1, a2, a3, a4, a5); }
#define MultiByteToWideChar cxw_MultiByteToWideChar
extern void OutputDebugStringA(LPCSTR);
static void cxw_OutputDebugStringA(LPCSTR a0) { OutputDebugStringA(a0); }
#define OutputDebugStringA cxw_OutputDebugStringA
extern BOOL QueryPerformanceCounter(LARGE_INTEGER*);
static BOOL cxw_QueryPerformanceCounter(LARGE_INTEGER* a0) { return QueryPerformanceCounter(a0); }
#define QueryPerformanceCounter cxw_QueryPerformanceCounter
extern BOOL ReadFile(HANDLE, LPVOID, DWORD, LPDWORD, LPOVERLAPPED);
static BOOL cxw_ReadFile(HANDLE a0, LPVOID a1, DWORD a2, LPDWORD a3, LPOVERLAPPED a4) { return ReadFile(a0, a1, a2, a3, a4); }
#define ReadFile cxw_ReadFile
extern BOOL SetEndOfFile(HANDLE);
static BOOL cxw_SetEndOfFile(HANDLE a0) { return SetEndOfFile(a0); }
#define SetEndOfFile cxw_SetEndOfFile
extern BOOL SetFilePointerEx(HANDLE, LONGLONG, LARGE_INTEGER*, DWORD);
static BOOL cxw_SetFilePointerEx(HANDLE a0, LARGE_INTEGER a1, LARGE_INTEGER* a2, DWORD a3) { return SetFilePointerEx(a0, a1.QuadPart, a2, a3); }
#define SetFilePointerEx cxw_SetFilePointerEx
extern void Sleep(DWORD);
static void cxw_Sleep(DWORD a0) { Sleep(a0); }
#define Sleep cxw_Sleep
extern BOOL UnlockFileEx(HANDLE, DWORD, DWORD, DWORD, LPOVERLAPPED);
static BOOL cxw_UnlockFileEx(HANDLE a0, DWORD a1, DWORD a2, DWORD a3, LPOVERLAPPED a4) { return UnlockFileEx(a0, a1, a2, a3, a4); }
#define UnlockFileEx cxw_UnlockFileEx
extern DWORD WaitForSingleObject(HANDLE, DWORD);
static DWORD cxw_WaitForSingleObject(HANDLE a0, DWORD a1) { return WaitForSingleObject(a0, a1); }
#define WaitForSingleObject cxw_WaitForSingleObject
extern DWORD WaitForSingleObjectEx(HANDLE, DWORD, BOOL);
static DWORD cxw_WaitForSingleObjectEx(HANDLE a0, DWORD a1, BOOL a2) { return WaitForSingleObjectEx(a0, a1, a2); }
#define WaitForSingleObjectEx cxw_WaitForSingleObjectEx
extern int WideCharToMultiByte(UINT, DWORD, LPCWSTR, int, LPSTR, int, LPCSTR, LPBOOL);
static int cxw_WideCharToMultiByte(UINT a0, DWORD a1, LPCWSTR a2, int a3, LPSTR a4, int a5, LPCSTR a6, LPBOOL a7) { return WideCharToMultiByte(a0, a1, a2, a3, a4, a5, a6, a7); }
#define WideCharToMultiByte cxw_WideCharToMultiByte
extern BOOL WriteFile(HANDLE, LPCVOID, DWORD, LPDWORD, LPOVERLAPPED);
static BOOL cxw_WriteFile(HANDLE a0, LPCVOID a1, DWORD a2, LPDWORD a3, LPOVERLAPPED a4) { return WriteFile(a0, a1, a2, a3, a4); }
#define WriteFile cxw_WriteFile
extern UINT GetDriveTypeW(LPCWSTR);
static UINT cxw_GetDriveTypeW(LPCWSTR a0) { return GetDriveTypeW(a0); }
#define GetDriveTypeW cxw_GetDriveTypeW
extern BOOL FlushViewOfFile(LPCVOID, SIZE_T);
static BOOL cxw_FlushViewOfFile(LPCVOID a0, SIZE_T a1) { return FlushViewOfFile(a0, a1); }
#define FlushViewOfFile cxw_FlushViewOfFile
extern LPVOID MapViewOfFile(HANDLE, DWORD, DWORD, DWORD, SIZE_T);
static LPVOID cxw_MapViewOfFile(HANDLE a0, DWORD a1, DWORD a2, DWORD a3, SIZE_T a4) { return MapViewOfFile(a0, a1, a2, a3, a4); }
#define MapViewOfFile cxw_MapViewOfFile
extern BOOL UnmapViewOfFile(LPCVOID);
static BOOL cxw_UnmapViewOfFile(LPCVOID a0) { return UnmapViewOfFile(a0); }
#define UnmapViewOfFile cxw_UnmapViewOfFile
extern HANDLE CreateEventW(LPSECURITY_ATTRIBUTES, BOOL, BOOL, LPCWSTR);
static HANDLE cxw_CreateEventW(LPSECURITY_ATTRIBUTES a0, BOOL a1, BOOL a2, LPCWSTR a3) { return CreateEventW(a0, a1, a2, a3); }
#define CreateEventW cxw_CreateEventW
#define CreateEvent CreateEventW
/* only extension loading, which is left out, uses these */
static HMODULE cxw_LoadLibraryW(LPCWSTR name) { return 0; }
static FARPROC cxw_GetProcAddress(HMODULE m, LPCSTR name) { return 0; }
static BOOL cxw_FreeLibrary(HMODULE m) { return 0; }
#define LoadLibraryW cxw_LoadLibraryW
#define GetProcAddress cxw_GetProcAddress
#define FreeLibrary cxw_FreeLibrary
/* one thread only: SQLITE_THREADSAFE is 0 */
static LONG cxw_InterlockedCompareExchange(LONG *p, LONG to, LONG from) { LONG was = *p; if (was == from) *p = to; return was; }
#define InterlockedCompareExchange cxw_InterlockedCompareExchange
#ifndef FILENAME_MAX
#define FILENAME_MAX 260
#endif
#endif
