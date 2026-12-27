// Temporary local link shim: minimal CRT symbols for the Blood toolchain probe.
#include <stdarg.h>
#include <stddef.h>
typedef struct _iobuf FILE;
__declspec(dllimport) void __stdcall ExitProcess(unsigned int code);
__declspec(dllimport) int __cdecl __stdio_common_vfprintf(unsigned long long, FILE*, const char*, void*, va_list);
__declspec(dllimport) int __cdecl __stdio_common_vsnprintf_s(unsigned long long, char*, size_t, size_t, const char*, void*, va_list);
__declspec(dllimport) FILE* __cdecl __acrt_iob_func(unsigned);
__declspec(dllimport) char* __cdecl GetCommandLineA(void);

unsigned long _tls_index = 0;
int _fltused = 1;
typedef struct { unsigned long long StartAddressOfRawData, EndAddressOfRawData, AddressOfIndex, AddressOfCallBacks; unsigned long SizeOfZeroFill, Characteristics; } IMAGE_TLS_DIRECTORY64;
#pragma section(".tls", read, write)
#pragma section(".tls$ZZZ", read, write)
__declspec(allocate(".tls")) char _tls_start = 0;
__declspec(allocate(".tls$ZZZ")) char _tls_end = 0;
#pragma section(".rdata$T", read)
__declspec(allocate(".rdata$T")) const IMAGE_TLS_DIRECTORY64 _tls_used = { (unsigned long long)&_tls_start, (unsigned long long)&_tls_end, (unsigned long long)&_tls_index, 0, 0, 0 };

extern int main(int argc, char **argv);
static char *g_argv[256];
static char g_argbuf[16384];
static int parse_cmdline(char *line, char **argv, int max) {
    int argc = 0; char *out = g_argbuf;
    while (*line && argc < max - 1) {
        while (*line == ' ' || *line == '\t') line++;
        if (!*line) break;
        argv[argc++] = out;
        int quote = 0;
        while (*line) {
            if (*line == '"') { quote = !quote; line++; continue; }
            if (!quote && (*line == ' ' || *line == '\t')) break;
            *out++ = *line++;
        }
        *out++ = 0;
    }
    argv[argc] = 0;
    return argc;
}

void mainCRTStartup(void) {
    int argc = parse_cmdline(GetCommandLineA(), g_argv, 255);
    int rc = main(argc, g_argv);
    ExitProcess((unsigned int)rc);
}

int printf(const char *fmt, ...) {
    va_list ap;
    va_start(ap, fmt);
    int r = __stdio_common_vfprintf(0ull, __acrt_iob_func(1), fmt, NULL, ap);
    va_end(ap);
    return r;
}

int snprintf(char *buf, size_t count, const char *fmt, ...) {
    va_list ap;
    va_start(ap, fmt);
    int r = __stdio_common_vsnprintf_s(2ull, buf, count, (size_t)-1, fmt, NULL, ap);
    va_end(ap);
    return r;
}

void *memcpy(void *dst, const void *src, size_t n) { unsigned char *d = dst; const unsigned char *s = src; for (size_t i = 0; i < n; i++) d[i] = s[i]; return dst; }
void *memmove(void *dst, const void *src, size_t n) { unsigned char *d = dst; const unsigned char *s = src; if (d < s) { for (size_t i = 0; i < n; i++) d[i] = s[i]; } else { for (size_t i = n; i > 0; i--) d[i-1] = s[i-1]; } return dst; }
void *memset(void *dst, int c, size_t n) { unsigned char *d = dst; for (size_t i = 0; i < n; i++) d[i] = (unsigned char)c; return dst; }
int memcmp(const void *a, const void *b, size_t n) { const unsigned char *x = a; const unsigned char *y = b; for (size_t i = 0; i < n; i++) { if (x[i] != y[i]) return (int)x[i] - (int)y[i]; } return 0; }

void *memchr(const void *s, int c, size_t n) { const unsigned char *p = s; for (size_t i = 0; i < n; i++) { if (p[i] == (unsigned char)c) return (void *)(p + i); } return NULL; }
