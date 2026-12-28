// Blood IDM setup wrapper: maps /S and /quiet to Inno Setup silent flags and
// forwards the inner installer's exit code. The inner Inno Setup exe is appended
// to this wrapper (footer: uint64 innerSize, 8-byte magic "BIDMSET1").
// Built freestanding (no CRT) with clang-cl + lld-link; see scripts/install-build-v03.ps1.
typedef unsigned short wchar_t;
typedef unsigned long DWORD;
typedef unsigned long long u64;
typedef long long i64;
typedef int BOOL;
typedef void* HANDLE;
typedef void* HMODULE;
typedef void* HINSTANCE;
typedef void* HWND;
typedef const wchar_t* LPCWSTR;
typedef wchar_t* LPWSTR;
typedef unsigned short WORD;

typedef struct { i64 QuadPart; } LARGE_INTEGER;
typedef struct {
    DWORD cbSize;
    DWORD fMask;
    HWND hwnd;
    LPCWSTR lpVerb;
    LPCWSTR lpFile;
    LPCWSTR lpParameters;
    LPCWSTR lpDirectory;
    int nShow;
    HINSTANCE hInstApp;
    void* lpIDList;
    LPCWSTR lpClass;
    void* hkeyClass;
    DWORD dwHotKey;
    void* hIcon;
    HANDLE hProcess;
} SHELLEXECUTEINFOW;

__declspec(dllimport) DWORD GetModuleFileNameW(HMODULE, LPWSTR, DWORD);
__declspec(dllimport) HANDLE CreateFileW(LPCWSTR, DWORD, DWORD, void*, DWORD, DWORD, HANDLE);
__declspec(dllimport) BOOL GetFileSizeEx(HANDLE, LARGE_INTEGER*);
__declspec(dllimport) BOOL SetFilePointerEx(HANDLE, LARGE_INTEGER, LARGE_INTEGER*, DWORD);
__declspec(dllimport) BOOL ReadFile(HANDLE, void*, DWORD, DWORD*, void*);
__declspec(dllimport) BOOL WriteFile(HANDLE, const void*, DWORD, DWORD*, void*);
__declspec(dllimport) BOOL FlushFileBuffers(HANDLE);
__declspec(dllimport) BOOL CloseHandle(HANDLE);
__declspec(dllimport) BOOL DeleteFileW(LPCWSTR);
__declspec(dllimport) DWORD GetTempPathW(DWORD, LPWSTR);
__declspec(dllimport) DWORD GetCurrentProcessId(void);
__declspec(dllimport) HANDLE GetProcessHeap(void);
__declspec(dllimport) void* HeapAlloc(HANDLE, DWORD, unsigned long long);
__declspec(dllimport) void* HeapReAlloc(HANDLE, DWORD, void*, unsigned long long);
__declspec(dllimport) BOOL HeapFree(HANDLE, DWORD, void*);
__declspec(dllimport) LPWSTR GetCommandLineW(void);
__declspec(dllimport) DWORD GetLastError(void);
__declspec(dllimport) void ExitProcess(DWORD);
__declspec(dllimport) void Sleep(DWORD);
__declspec(dllimport) DWORD WaitForSingleObject(HANDLE, DWORD);
__declspec(dllimport) BOOL GetExitCodeProcess(HANDLE, DWORD*);
__declspec(dllimport) BOOL ShellExecuteExW(SHELLEXECUTEINFOW*);
__declspec(dllimport) LPWSTR* CommandLineToArgvW(LPCWSTR, int*);
__declspec(dllimport) void* LocalFree(void*);

#define INVALID_HANDLE_VALUE ((HANDLE)(i64)-1)
#define GENERIC_READ 0x80000000UL
#define GENERIC_WRITE 0x40000000UL
#define FILE_SHARE_READ 1
#define FILE_SHARE_DELETE 4
#define OPEN_EXISTING 3
#define CREATE_ALWAYS 2
#define FILE_ATTRIBUTE_NORMAL 0x80
#define FILE_ATTRIBUTE_TEMPORARY 0x100
#define FILE_BEGIN 0
#define INFINITE 0xFFFFFFFFUL
#define SEE_MASK_NOCLOSEPROCESS 0x00000040UL
#define SEE_MASK_FLAG_NO_UI 0x00000400UL
#define SW_SHOWNORMAL 1
#define ERROR_CANCELLED 1223

static const unsigned char MAGIC[8] = { 'B','I','D','M','S','E','T','1' };

void* memcpy(void* d, const void* s, unsigned long long n) { unsigned char* a = (unsigned char*)d; const unsigned char* b = (const unsigned char*)s; while (n--) *a++ = *b++; return d; }
void* memset(void* d, int c, unsigned long long n) { unsigned char* a = (unsigned char*)d; while (n--) *a++ = (unsigned char)c; return d; }
int memcmp(const void* a, const void* b, unsigned long long n) { const unsigned char* x = (const unsigned char*)a; const unsigned char* y = (const unsigned char*)b; while (n--) { if (*x != *y) return (int)*x - (int)*y; x++; y++; } return 0; }

unsigned long long wcslen(const wchar_t* s) { unsigned long long n = 0; while (s[n]) n++; return n; }
#define wlen wcslen
static void wcopy(wchar_t* d, const wchar_t* s) { while ((*d++ = *s++) != 0) {} }
static void wcat(wchar_t* d, const wchar_t* s) { d += wlen(d); wcopy(d, s); }
static int ieq(const wchar_t* a, const wchar_t* b) {
    for (;; a++, b++) {
        wchar_t x = *a, y = *b;
        if (x >= 'A' && x <= 'Z') x += 32;
        if (y >= 'A' && y <= 'Z') y += 32;
        if (x != y) return 0;
        if (x == 0) return 1;
    }
}
static int needsQuote(const wchar_t* a) {
    if (!*a) return 1;
    for (; *a; a++) if (*a == L' ' || *a == L'\t' || *a == L'\n' || *a == L'\v' || *a == L'"') return 1;
    return 0;
}

typedef struct { wchar_t* p; unsigned long long len; unsigned long long cap; } Buf;
static void breserve(Buf* b, unsigned long long extra) {
    unsigned long long need = b->len + extra + 2;
    if (need <= b->cap) return;
    while (b->cap < need) b->cap *= 2;
    b->p = (wchar_t*)HeapReAlloc(GetProcessHeap(), 0, b->p, b->cap * 2);
}
static void bchar(Buf* b, wchar_t c) { breserve(b, 1); b->p[b->len++] = c; b->p[b->len] = 0; }
static void bquoted(Buf* b, const wchar_t* arg) {
    unsigned long long alen = wlen(arg);
    breserve(b, alen * 2 + 4);
    int quote = needsQuote(arg);
    if (quote) b->p[b->len++] = L'"';
    for (const wchar_t* p = arg; ; ++p) {
        unsigned long long bs = 0;
        while (*p == L'\\') { ++p; ++bs; }
        if (*p == 0) {
            if (quote) for (unsigned long long i = 0; i < bs * 2; i++) b->p[b->len++] = L'\\';
            break;
        } else if (*p == L'"') {
            for (unsigned long long i = 0; i < bs * 2 + 1; i++) b->p[b->len++] = L'\\';
            b->p[b->len++] = L'"';
        } else {
            for (unsigned long long i = 0; i < bs; i++) b->p[b->len++] = L'\\';
            b->p[b->len++] = *p;
        }
    }
    if (quote) b->p[b->len++] = L'"';
    b->p[b->len] = 0;
}

static wchar_t self[2048];
static wchar_t tmpDir[600];
static wchar_t tmpFile[700];
static DWORD run(void) {
    DWORD n = GetModuleFileNameW(0, self, 2048);
    if (n == 0 || n >= 2048) return 2;

    HANDLE f = CreateFileW(self, GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_DELETE, 0, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, 0);
    if (f == INVALID_HANDLE_VALUE) return 2;
    LARGE_INTEGER size;
    if (!GetFileSizeEx(f, &size) || size.QuadPart < 1024) { CloseHandle(f); return 2; }
    unsigned char footer[16];
    LARGE_INTEGER pos;
    pos.QuadPart = size.QuadPart - 16;
    DWORD got = 0;
    if (!SetFilePointerEx(f, pos, 0, FILE_BEGIN) || !ReadFile(f, footer, 16, &got, 0) || got != 16) { CloseHandle(f); return 2; }
    u64 innerSize = 0;
    memcpy(&innerSize, footer, 8);
    if (memcmp(footer + 8, MAGIC, 8) != 0 || innerSize == 0 || innerSize > (u64)size.QuadPart - 16) { CloseHandle(f); return 2; }
    LARGE_INTEGER innerPos;
    innerPos.QuadPart = (i64)((u64)size.QuadPart - 16 - innerSize);

    DWORD tn = GetTempPathW(599, tmpDir);
    if (tn == 0 || tn > 599) { CloseHandle(f); return 2; }
    wchar_t num[24];
    DWORD pid = GetCurrentProcessId();
    int ni = 0;
    do { num[ni++] = (wchar_t)(L'0' + (pid % 10)); pid /= 10; } while (pid && ni < 23);
    wchar_t pidStr[24];
    for (int i = 0; i < ni; i++) pidStr[i] = num[ni - 1 - i];
    pidStr[ni] = 0;
    wcopy(tmpFile, tmpDir);
    wcat(tmpFile, L"BloodIDM-Setup-");
    wcat(tmpFile, pidStr);
    wcat(tmpFile, L".tmp.exe");
    DeleteFileW(tmpFile);
    HANDLE out = CreateFileW(tmpFile, GENERIC_WRITE, 0, 0, CREATE_ALWAYS, FILE_ATTRIBUTE_TEMPORARY, 0);
    if (out == INVALID_HANDLE_VALUE) { CloseHandle(f); return 2; }
    if (!SetFilePointerEx(f, innerPos, 0, FILE_BEGIN)) { CloseHandle(out); CloseHandle(f); DeleteFileW(tmpFile); return 2; }
    unsigned char* buf = (unsigned char*)HeapAlloc(GetProcessHeap(), 0, 1 << 20);
    if (!buf) { CloseHandle(out); CloseHandle(f); DeleteFileW(tmpFile); return 2; }
    u64 left = innerSize;
    BOOL ok = 1;
    while (left > 0) {
        DWORD chunk = (DWORD)(left > (1 << 20) ? (1 << 20) : left);
        DWORD rd = 0, wr = 0;
        if (!ReadFile(f, buf, chunk, &rd, 0) || rd != chunk || !WriteFile(out, buf, rd, &wr, 0) || wr != rd) { ok = 0; break; }
        left -= rd;
    }
    HeapFree(GetProcessHeap(), 0, buf);
    FlushFileBuffers(out);
    CloseHandle(out);
    CloseHandle(f);
    if (!ok) { DeleteFileW(tmpFile); return 2; }

    int argc = 0;
    LPWSTR* argv = CommandLineToArgvW(GetCommandLineW(), &argc);
    if (!argv) { DeleteFileW(tmpFile); return 2; }
    Buf cmd;
    cmd.cap = 4096;
    cmd.len = 0;
    cmd.p = (wchar_t*)HeapAlloc(GetProcessHeap(), 0, cmd.cap * 2);
    if (!cmd.p) { LocalFree(argv); DeleteFileW(tmpFile); return 2; }
    cmd.p[0] = 0;
    bquoted(&cmd, tmpFile);
    int silent = 0;
    for (int i = 1; i < argc; i++) {
        LPWSTR a = argv[i];
        if (ieq(a, L"/S") || ieq(a, L"-S") || ieq(a, L"/quiet") || ieq(a, L"-quiet") || ieq(a, L"--quiet")) { silent = 1; continue; }
        bchar(&cmd, L' ');
        bquoted(&cmd, a);
    }
    if (silent) {
        breserve(&cmd, 64);
        wcat(cmd.p, L" /VERYSILENT /SUPPRESSMSGBOXES /NORESTART");
        cmd.len = wlen(cmd.p);
    }
    LocalFree(argv);

    SHELLEXECUTEINFOW sei;
    memset(&sei, 0, sizeof(sei));
    sei.cbSize = sizeof(sei);
    sei.fMask = SEE_MASK_NOCLOSEPROCESS | SEE_MASK_FLAG_NO_UI;
    sei.lpVerb = L"runas";
    sei.lpFile = tmpFile;
    const wchar_t* params = cmd.p + wlen(tmpFile);
    while (*params == L' ') params++;
    sei.lpParameters = params;
    sei.nShow = SW_SHOWNORMAL;
    if (!ShellExecuteExW(&sei) || !sei.hProcess) {
        DWORD err = GetLastError();
        HeapFree(GetProcessHeap(), 0, cmd.p);
        DeleteFileW(tmpFile);
        return (err == ERROR_CANCELLED) ? 1223 : 2;
    }
    WaitForSingleObject(sei.hProcess, INFINITE);
    DWORD code = 2;
    GetExitCodeProcess(sei.hProcess, &code);
    CloseHandle(sei.hProcess);
    HeapFree(GetProcessHeap(), 0, cmd.p);
    for (int i = 0; i < 20; i++) {
        if (DeleteFileW(tmpFile)) break;
        Sleep(100);
    }
    return code;
}

void entry(void) { ExitProcess(run()); }
