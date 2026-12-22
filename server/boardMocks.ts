// Simuladores ligeros de placas para Mon Code. No son la placa real: imitan las funciones más usadas para que el
// código compile y se ejecute en el servidor de pruebas, con un reloj virtual (delay/sleep no esperan de verdad)
// y un registro de lo que harían los pines. Así el agente puede probar y corregir antes de subirlo a la placa.

/** Segundos simulados antes de cortar un programa que repite para siempre (loop() o while True). */
export const SIM_SECONDS = 12;

/** Núcleo de Arduino falso (C++17). Funciona en UNO/Nano/Mega/ESP32 para la lógica, pines, Serial y tiempos. */
export const ARDUINO_H = String.raw`#pragma once
// Simulador de Mon Code: NO es la placa real. Imita el núcleo de Arduino para probar la lógica.
#include <cstdio>
#include <cstdlib>
#include <cstdint>
#include <cstring>
#include <cmath>
#include <cstdarg>
#include <string>
#include <iostream>
typedef uint8_t byte; typedef bool boolean; typedef uint16_t word;
#define HIGH 1
#define LOW 0
#define INPUT 0
#define OUTPUT 1
#define INPUT_PULLUP 2
#define INPUT_PULLDOWN 3
#define LED_BUILTIN 13
#define A0 14
#define A1 15
#define A2 16
#define A3 17
#define A4 18
#define A5 19
#define A6 20
#define A7 21
#define DEC 10
#define HEX 16
#define BIN 2
#define OCT 8
#define CHANGE 1
#define FALLING 2
#define RISING 3
#ifndef PI
#define PI 3.1415926535897932384626433832795
#endif
#define HALF_PI 1.5707963267948966192313216916398
#define TWO_PI 6.283185307179586476925286766559
#define DEG_TO_RAD 0.017453292519943295769236907684886
#define RAD_TO_DEG 57.295779513082320876798154814105
#define F(x) (x)
#define PSTR(x) (x)
#define PROGMEM
#define pgm_read_byte(p) (*(const unsigned char*)(p))
using std::isnan; using std::isinf;
#define sq(x) ((x)*(x))
#define bitRead(v, b) (((v) >> (b)) & 0x01)
#define bitSet(v, b) ((v) |= (1UL << (b)))
#define bitClear(v, b) ((v) &= ~(1UL << (b)))
#define bitWrite(v, b, x) ((x) ? bitSet(v, b) : bitClear(v, b))
#define bit(b) (1UL << (b))
#define lowByte(w) ((uint8_t)((w) & 0xff))
#define highByte(w) ((uint8_t)((w) >> 8))
#define digitalPinToInterrupt(p) (p)
#define radians(d) ((d) * DEG_TO_RAD)
#define degrees(r) ((r) * RAD_TO_DEG)
template <class A, class B> inline auto min(A a, B b) -> decltype(a < b ? a : b) { return a < b ? a : b; }
template <class A, class B> inline auto max(A a, B b) -> decltype(a > b ? a : b) { return a > b ? a : b; }
template <class T> inline T constrain(T x, T a, T b) { return x < a ? a : (x > b ? b : x); }
template <class T, class U, class V> inline T constrain(T x, U a, V b) { return x < (T)a ? (T)a : (x > (T)b ? (T)b : x); }
inline long map(long x, long a, long b, long c, long d) { return b == a ? c : (x - a) * (d - c) / (b - a) + c; }

namespace mon {
  static unsigned long long us = 0; static unsigned long long limitMs = __MON_LIMIT_MS__; static unsigned long loops = 0;
  static int mode[64]; static int val[64]; static int pwm[64]; static unsigned changes[64]; static bool used[64]; static unsigned logged = 0;
  static void (*isr[64])() = {0}; static int isrMode[64]; static int lastIn[64];
  inline double secs() { return us / 1000000.0; }
  inline void ev(const char* fmt, ...) {
    if (logged >= 400) { if (logged == 400) { std::printf("⚡ (hay más cambios de pines; no se muestran todos)\n"); logged++; } return; }
    logged++; std::printf("⚡ [%7.3f s] ", secs()); va_list a; va_start(a, fmt); std::vprintf(fmt, a); va_end(a); std::printf("\n");
  }
  inline bool pressed(int p) { unsigned long long ms = us / 1000; return (ms % 5000) >= 2000 && (ms % 5000) < 2400; }
  inline int readPin(int p) { if (p < 0 || p >= 64) return 0; if (mode[p] == INPUT_PULLUP) return pressed(p) ? LOW : HIGH; if (mode[p] == INPUT || mode[p] == INPUT_PULLDOWN) return pressed(p) ? HIGH : LOW; return val[p]; }
  void end();
  inline void irq() {
    for (int p = 0; p < 64; p++) if (isr[p]) { int v = readPin(p); if (v != lastIn[p]) { bool fire = isrMode[p] == CHANGE || (isrMode[p] == RISING && v) || (isrMode[p] == FALLING && !v); lastIn[p] = v; if (fire) isr[p](); } }
  }
  inline bool anyIsr() { for (int p = 0; p < 64; p++) if (isr[p]) return true; return false; }
  // Avanza el reloj virtual. Con interrupciones activas avanza de 5 en 5 ms para no saltarse ningún cambio de pin.
  inline void advance(unsigned long long d) { bool fine = anyIsr(); while (d) { unsigned long long s = fine && d > 5000 ? 5000 : d; us += s; d -= s; if (fine) irq(); if (us / 1000 >= limitMs) end(); } }
}
inline unsigned long millis() { mon::advance(1); return (unsigned long)(mon::us / 1000); }
inline unsigned long micros() { mon::advance(1); return (unsigned long)mon::us; }
inline void delay(unsigned long ms) { mon::advance((unsigned long long)ms * 1000ULL); }
inline void delayMicroseconds(unsigned int u) { mon::advance(u); }
inline void yield() {}
inline void noInterrupts() {}
inline void interrupts() {}
inline void pinMode(int p, int m) { if (p < 0 || p >= 64) return; mon::mode[p] = m; mon::used[p] = true; mon::lastIn[p] = mon::readPin(p);
  mon::ev("pin %d como %s", p, m == OUTPUT ? "SALIDA" : m == INPUT_PULLUP ? "ENTRADA con pull-up (simulo un botón: pulsado de 2,0 a 2,4 s cada 5 s)" : "ENTRADA (simulo una señal: activa de 2,0 a 2,4 s cada 5 s)"); }
inline void digitalWrite(int p, int v) { if (p < 0 || p >= 64) return; v = v ? 1 : 0; mon::used[p] = true; if (mon::mode[p] != OUTPUT && !mon::val[p] && v) mon::ev("aviso: escribes en el pin %d sin pinMode(%d, OUTPUT)", p, p);
  if (mon::val[p] != v) { mon::val[p] = v; mon::changes[p]++; mon::ev("pin %d → %s", p, v ? "HIGH" : "LOW"); } }
inline int digitalRead(int p) { mon::used[p & 63] = true; return mon::readPin(p); }
inline int analogRead(int p) { mon::used[p & 63] = true; return (int)(512 + 400 * std::sin(mon::us / 1000000.0 + p)); }
inline void analogWrite(int p, int v) { if (p < 0 || p >= 64) return; mon::used[p] = true; if (mon::pwm[p] != v) { mon::pwm[p] = v; mon::changes[p]++; mon::ev("pin %d PWM → %d (%d%%)", p, v, v * 100 / 255); } }
inline void analogReadResolution(int) {}
inline void analogWriteResolution(int) {}
inline void tone(int p, unsigned f, unsigned long d = 0) { mon::ev("pin %d sonido %u Hz%s", p, f, d ? "" : " (hasta noTone)"); }
inline void noTone(int p) { mon::ev("pin %d silencio", p); }
inline unsigned long pulseIn(int, int, unsigned long = 1000000) { mon::advance(1200); return 1160; }
inline void attachInterrupt(int p, void (*f)(), int m) { if (p < 0 || p >= 64) return; mon::isr[p] = f; mon::isrMode[p] = m; mon::lastIn[p] = mon::readPin(p); mon::ev("interrupción en el pin %d", p); }
inline void detachInterrupt(int p) { if (p >= 0 && p < 64) mon::isr[p] = 0; }
inline void randomSeed(unsigned long s) { std::srand((unsigned)s); }
inline long random(long b) { return b <= 0 ? 0 : std::rand() % b; }
inline long random(long a, long b) { return b <= a ? a : a + std::rand() % (b - a); }

class String {
 public:
  std::string s;
  String() {}
  String(const char* c) : s(c ? c : "") {}
  String(const std::string& c) : s(c) {}
  String(char c) : s(1, c) {}
  String(int v, int base = 10) { fromInt(v, base); }
  String(unsigned v, int base = 10) { fromInt((long long)v, base); }
  String(long v, int base = 10) { fromInt(v, base); }
  String(unsigned long v, int base = 10) { fromInt((long long)v, base); }
  String(float v, int d = 2) { fromF(v, d); }
  String(double v, int d = 2) { fromF(v, d); }
  void fromInt(long long v, int base) { if (base == 10) { s = std::to_string(v); return; } char b[70]; int i = 69; b[i] = 0; unsigned long long u = (unsigned long long)v; if (!u) b[--i] = '0'; while (u) { b[--i] = "0123456789ABCDEF"[u % base]; u /= base; } s = b + i; }
  void fromF(double v, int d) { char b[64]; std::snprintf(b, sizeof b, "%.*f", d, v); s = b; }
  unsigned length() const { return (unsigned)s.size(); }
  bool isEmpty() const { return s.empty(); }
  bool reserve(unsigned n) { s.reserve(n); return true; }
  const char* c_str() const { return s.c_str(); }
  char charAt(unsigned i) const { return i < s.size() ? s[i] : 0; }
  char operator[](unsigned i) const { return charAt(i); }
  void setCharAt(unsigned i, char c) { if (i < s.size()) s[i] = c; }
  long toInt() const { return std::atol(s.c_str()); }
  float toFloat() const { return (float)std::atof(s.c_str()); }
  double toDouble() const { return std::atof(s.c_str()); }
  int indexOf(char c, unsigned from = 0) const { auto r = s.find(c, from); return r == std::string::npos ? -1 : (int)r; }
  int indexOf(const String& t, unsigned from = 0) const { auto r = s.find(t.s, from); return r == std::string::npos ? -1 : (int)r; }
  int lastIndexOf(char c) const { auto r = s.rfind(c); return r == std::string::npos ? -1 : (int)r; }
  String substring(unsigned a) const { return a >= s.size() ? String() : String(s.substr(a)); }
  String substring(unsigned a, unsigned b) const { if (a > b) { unsigned t = a; a = b; b = t; } return a >= s.size() ? String() : String(s.substr(a, b - a)); }
  bool startsWith(const String& t) const { return s.rfind(t.s, 0) == 0; }
  bool endsWith(const String& t) const { return s.size() >= t.s.size() && s.compare(s.size() - t.s.size(), t.s.size(), t.s) == 0; }
  bool equals(const String& t) const { return s == t.s; }
  bool equalsIgnoreCase(const String& t) const { String a = *this, b = t; a.toLowerCase(); b.toLowerCase(); return a.s == b.s; }
  void toUpperCase() { for (auto& c : s) c = (char)std::toupper((unsigned char)c); }
  void toLowerCase() { for (auto& c : s) c = (char)std::tolower((unsigned char)c); }
  void trim() { size_t a = s.find_first_not_of(" \t\r\n"); size_t b = s.find_last_not_of(" \t\r\n"); s = a == std::string::npos ? "" : s.substr(a, b - a + 1); }
  void replace(const String& f, const String& t) { if (f.s.empty()) return; size_t p = 0; while ((p = s.find(f.s, p)) != std::string::npos) { s.replace(p, f.s.size(), t.s); p += t.s.size(); } }
  void remove(unsigned i, unsigned n = 1) { if (i < s.size()) s.erase(i, n); }
  bool concat(const String& t) { s += t.s; return true; }
  String& operator+=(const String& t) { s += t.s; return *this; }
  String& operator+=(const char* t) { s += t; return *this; }
  String& operator+=(char c) { s += c; return *this; }
  String& operator+=(int v) { s += std::to_string(v); return *this; }
  String& operator+=(long v) { s += std::to_string(v); return *this; }
  String& operator+=(unsigned long v) { s += std::to_string(v); return *this; }
  String& operator+=(double v) { s += String(v).s; return *this; }
  bool operator==(const String& t) const { return s == t.s; }
  bool operator!=(const String& t) const { return s != t.s; }
  bool operator<(const String& t) const { return s < t.s; }
  bool operator==(const char* t) const { return s == (t ? t : ""); }
  bool operator!=(const char* t) const { return !(*this == t); }
};
inline String operator+(const String& a, const String& b) { return String(a.s + b.s); }
inline String operator+(const String& a, const char* b) { return String(a.s + (b ? b : "")); }
inline String operator+(const char* a, const String& b) { return String(std::string(a ? a : "") + b.s); }
inline String operator+(const String& a, char b) { return String(a.s + b); }
inline String operator+(const String& a, int b) { return a + String(b); }
inline String operator+(const String& a, long b) { return a + String(b); }
inline String operator+(const String& a, unsigned long b) { return a + String(b); }
inline String operator+(const String& a, double b) { return a + String(b); }

class Print {
 public:
  virtual ~Print() {}
  virtual size_t write(uint8_t c) { std::putchar(c); return 1; }
  size_t write(const char* t) { return print(t); }
  size_t print(const char* t) { std::fputs(t ? t : "", stdout); return t ? std::strlen(t) : 0; }
  size_t print(const String& t) { return print(t.c_str()); }
  size_t print(char c) { std::putchar(c); return 1; }
  size_t print(int v, int b = DEC) { return print(String((long)v, b)); }
  size_t print(unsigned v, int b = DEC) { return print(String((unsigned long)v, b)); }
  size_t print(long v, int b = DEC) { return print(String(v, b)); }
  size_t print(unsigned long v, int b = DEC) { return print(String(v, b)); }
  size_t print(long long v, int b = DEC) { return print(String((long)v, b)); }
  size_t print(unsigned char v, int b = DEC) { return print(String((unsigned long)v, b)); }
  size_t print(double v, int d = 2) { return print(String(v, d)); }
  size_t print(bool v) { return print((int)v); }
  size_t println() { std::putchar('\n'); return 1; }
  template <class T> size_t println(const T& v) { size_t n = print(v); return n + println(); }
  template <class T> size_t println(const T& v, int b) { size_t n = print(v, b); return n + println(); }
  int printf(const char* f, ...) { va_list a; va_start(a, f); int n = std::vprintf(f, a); va_end(a); return n; }
};

class HardwareSerial : public Print {
  std::string in; bool loaded = false; unsigned long timeout = 1000;
  void load() { if (loaded) return; loaded = true; int c; while ((c = std::getchar()) != EOF) in += (char)c; }
 public:
  void begin(unsigned long baud, int = 0) { mon::ev("Serial a %lu baudios (lo que envíes por la entrada de datos llega aquí)", baud); }
  void end() {}
  explicit operator bool() const { return true; }
  int available() { load(); return (int)in.size(); }
  int peek() { load(); return in.empty() ? -1 : (unsigned char)in[0]; }
  int read() { load(); if (in.empty()) return -1; int c = (unsigned char)in[0]; in.erase(0, 1); return c; }
  void setTimeout(unsigned long t) { timeout = t; }
  void flush() { std::fflush(stdout); }
  String readString() { load(); String r(in); in.clear(); return r; }
  String readStringUntil(char t) { load(); auto p = in.find(t); String r(in.substr(0, p)); in.erase(0, p == std::string::npos ? in.size() : p + 1); return r; }
  long parseInt() { load(); size_t i = 0; while (i < in.size() && !(std::isdigit((unsigned char)in[i]) || in[i] == '-')) i++; size_t j = i + (i < in.size() && in[i] == '-'); while (j < in.size() && std::isdigit((unsigned char)in[j])) j++; long v = std::atol(in.substr(i, j - i).c_str()); in.erase(0, j); return v; }
  float parseFloat() { load(); size_t i = 0; while (i < in.size() && !(std::isdigit((unsigned char)in[i]) || in[i] == '-' || in[i] == '.')) i++; size_t j = i; while (j < in.size() && (std::isdigit((unsigned char)in[j]) || in[j] == '-' || in[j] == '.')) j++; float v = (float)std::atof(in.substr(i, j - i).c_str()); in.erase(0, j); return v; }
};
static HardwareSerial Serial, Serial1, Serial2;

namespace mon {
  inline void end() {
    std::fflush(stdout);
    std::printf("\n── Simulación de Mon Code terminada: %.1f s simulados, %lu vueltas de loop().\n", secs(), loops);
    bool any = false; for (int p = 0; p < 64; p++) if (used[p]) { if (!any) std::printf("   Pines usados:"); any = true; std::printf(" %d (%s, %u cambios)", p, mode[p] == OUTPUT ? "salida" : "entrada", changes[p]); }
    if (any) std::printf("\n");
    std::printf("   Es una simulación: en la placa real revisa conexiones, voltajes y librerías.\n");
    std::fflush(stdout); std::_Exit(0);
  }
}
`;

/** Librerías comunes simuladas (cabeceras con el nombre real). Lo que no está aquí no se puede simular. */
export const ARDUINO_LIBS: Record<string, string> = {
  "Servo.h": `#pragma once\n#include "Arduino.h"\nclass Servo { int pin = -1, ang = 90; public:\n  uint8_t attach(int p, int = 544, int = 2400) { pin = p; mon::ev("servo en el pin %d", p); return 1; }\n  void detach() { pin = -1; }\n  void write(int a) { a = constrain(a, 0, 180); if (a != ang) { ang = a; mon::ev("servo (pin %d) → %d°", pin, a); } }\n  void writeMicroseconds(int u) { write((int)map(u, 544, 2400, 0, 180)); }\n  int read() { return ang; }\n  bool attached() { return pin >= 0; } };\n`,
  "Wire.h": `#pragma once\n#include "Arduino.h"\nclass TwoWire : public Print { public:\n  void begin(int = 0, int = 0) { mon::ev("I2C iniciado (simulado: no hay dispositivos conectados)"); }\n  void setClock(unsigned long) {}\n  void beginTransmission(int a) { mon::ev("I2C → dirección 0x%02X", a); }\n  uint8_t endTransmission(bool = true) { return 2; }\n  uint8_t requestFrom(int, int, int = 1) { return 0; }\n  int available() { return 0; }\n  int read() { return -1; }\n  using Print::write; size_t write(uint8_t) override { return 1; } };\nstatic TwoWire Wire;\n`,
  "SPI.h": `#pragma once\n#include "Arduino.h"\nclass SPIClass { public: void begin() {} void end() {} uint8_t transfer(uint8_t v) { return v; } };\nstatic SPIClass SPI;\n`,
  "EEPROM.h": `#pragma once\n#include "Arduino.h"\nclass EEPROMClass { uint8_t m[4096] = {0}; public:\n  void begin(size_t = 512) {} bool commit() { return true; }\n  uint8_t read(int a) { return m[a & 4095]; } void write(int a, uint8_t v) { m[a & 4095] = v; } void update(int a, uint8_t v) { write(a, v); }\n  template <class T> T& get(int a, T& t) { std::memcpy(&t, m + (a & 4095), sizeof(T)); return t; }\n  template <class T> const T& put(int a, const T& t) { std::memcpy(m + (a & 4095), &t, sizeof(T)); return t; }\n  size_t length() { return 1024; } };\nstatic EEPROMClass EEPROM;\n`,
  "LiquidCrystal.h": `#pragma once\n#include "Arduino.h"\nclass LiquidCrystal : public Print { int c = 0, r = 0; public:\n  template <class... A> LiquidCrystal(A...) {}\n  void begin(int cols, int rows) { mon::ev("pantalla LCD %dx%d", cols, rows); }\n  void clear() { mon::ev("LCD: borrar"); } void home() { c = r = 0; }\n  void setCursor(int x, int y) { c = x; r = y; }\n  void backlight() {} void noBacklight() {} void display() {} void noDisplay() {} void blink() {} void noBlink() {} void cursor() {} void noCursor() {}\n  using Print::write; size_t write(uint8_t ch) override { std::printf("%c", ch); return 1; }\n  size_t print(const char* t) { mon::ev("LCD fila %d col %d: «%s»", r, c, t ? t : ""); return t ? std::strlen(t) : 0; }\n  size_t print(const String& t) { return print(t.c_str()); }\n  template <class T> size_t print(T v) { return print(String(v)); }\n  template <class T> size_t print(T v, int b) { return print(String(v, b)); } };\n`,
  "LiquidCrystal_I2C.h": `#pragma once\n#include "LiquidCrystal.h"\nclass LiquidCrystal_I2C : public LiquidCrystal { public: template <class... A> LiquidCrystal_I2C(A...) {} void init() { mon::ev("LCD I2C iniciada"); } void begin(int c = 16, int r = 2) { LiquidCrystal::begin(c, r); } };\n`,
  "DHT.h": `#pragma once\n#include "Arduino.h"\n#define DHT11 11\n#define DHT22 22\nclass DHT { public: DHT(int p, int) { mon::ev("sensor DHT en el pin %d (simulado)", p); } void begin() {}\n  float readTemperature(bool f = false) { float t = 24.5f + 2 * std::sin(mon::us / 5000000.0); return f ? t * 9 / 5 + 32 : t; }\n  float readHumidity() { return 55.0f + 5 * std::sin(mon::us / 7000000.0); } };\n`,
  "WiFi.h": `#pragma once\n#include "Arduino.h"\n#define WL_CONNECTED 3\n#define WL_DISCONNECTED 6\n#define WIFI_STA 1\n#define WIFI_AP 2\nclass WiFiClass { bool on = false; public:\n  int begin(const char* ssid, const char* = nullptr) { mon::ev("WiFi: conectando a «%s» (simulado)", ssid ? ssid : ""); mon::advance(800000); on = true; return WL_CONNECTED; }\n  int status() { return on ? WL_CONNECTED : WL_DISCONNECTED; }\n  void mode(int) {} void disconnect(bool = false) { on = false; } void setHostname(const char*) {}\n  String localIP() { return String("192.168.1.50"); } String macAddress() { return String("24:6F:28:00:00:01"); } long RSSI() { return -55; }\n  bool softAP(const char* s, const char* = nullptr) { mon::ev("WiFi: punto de acceso «%s» (simulado)", s ? s : ""); return true; } String softAPIP() { return String("192.168.4.1"); } };\nstatic WiFiClass WiFi;\n`,
  "ESP8266WiFi.h": `#pragma once\n#include "WiFi.h"\n`
};

/** Funciones de nivel superior del sketch que no tienen prototipo antes de usarse (el IDE de Arduino los genera solo). */
const BASIC_TYPES = new Set(["void", "int", "long", "unsigned", "signed", "short", "float", "double", "bool", "boolean", "byte", "char", "word", "String", "const", "static", "inline", "size_t",
  "uint8_t", "uint16_t", "uint32_t", "uint64_t", "int8_t", "int16_t", "int32_t", "int64_t"]);
export function sketchPrototypes(code: string): string[] {
  // Quita comentarios y textos (dejando los saltos de línea) para contar llaves sin confundirse.
  const clean = code.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, " ")).replace(/\/\/[^\n]*/g, "").replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, '""');
  const known = new Set(BASIC_TYPES);
  for (const m of clean.matchAll(/#include\s*[<"]([\w./]+)\.h[>"]/g)) known.add(m[1].split("/").pop()!);
  ["Servo", "LiquidCrystal", "LiquidCrystal_I2C", "DHT", "TwoWire"].forEach(t => known.add(t));
  const out: string[] = []; let depth = 0; let pos = 0;
  const re = /([A-Za-z_][\w\s*&:<>,]*?)\b([A-Za-z_]\w*)\s*\(([^()]*)\)\s*\{/g;
  for (let m = re.exec(clean); m; m = re.exec(clean)) {
    for (; pos < m.index; pos++) { if (clean[pos] === "{") depth++; else if (clean[pos] === "}") depth--; }
    const head = m[1].trim().split(/\n/).pop()!.trim(); const name = m[2]; const params = m[3].trim();
    if (depth === 0 && head && !/^(if|for|while|switch|return|else|do)$/.test(name) && !/[=;]/.test(params) && !/\b(if|while|for|switch|return|else)\b/.test(head) && !/[=;(){}]/.test(head)) {
      const words = `${head} ${params}`.replace(/[*&<>,:]/g, " ").split(/\s+/).filter(w => w && !/^\d/.test(w));
      const types = params ? params.split(",").map(p => p.trim().replace(/\s*[*&]*\s*[A-Za-z_]\w*\s*(\[\s*\d*\s*\])?$/, "").trim()) : [];
      const typeWords = [...head.split(/\s+/), ...types.join(" ").split(/[\s*&]+/)].filter(Boolean);
      if (name !== "setup" && name !== "loop" && words.length && typeWords.every(w => known.has(w.replace(/[*&]/g, "")) || /^(std|unsigned|signed|long|short)$/.test(w)))
        out.push(`${head} ${name}(${params});`);
    }
    // Las llaves de esta cabecera se cuentan en la siguiente vuelta.
  }
  return out;
}

/** Arma el programa C++ que compila el servidor a partir del sketch (.ino): núcleo falso + prototipos + main(). */
export function arduinoProgram(sketch: string, sketchName = "sketch.ino"): string {
  const lines = sketch.split("\n");
  let head = 0; // includes y comentarios del principio: quedan antes de los prototipos
  while (head < lines.length && /^\s*(#\s*(include|define|pragma)\b.*|\/\/.*|)\s*$/.test(lines[head])) head++;
  const protos = sketchPrototypes(sketch);
  const name = sketchName.replace(/"/g, "");
  return [
    `#include "Arduino.h"`,
    `#line 1 "${name}"`, ...lines.slice(0, head),
    ...protos,
    `#line ${head + 1} "${name}"`, ...lines.slice(head),
    `#line 1 "simulador"`,
    `int main() { std::setvbuf(stdout, nullptr, _IOLBF, 0); setup(); for (;;) { loop(); mon::loops++; mon::advance(100); if (mon::loops > 3000000) mon::end(); } }`,
    ""
  ].join("\n");
}

/** Simulador de Raspberry Pi (gpiozero, RPi.GPIO) y MicroPython (machine, utime) en Python 3, con reloj virtual. */
export const PY_BOARD_RUNNER = String.raw`# Simulador de Mon Code: NO es la placa real. Imita los pines para probar la lógica con tiempo acelerado.
import sys, types, time as _time, math as _math, builtins as _b
_T = [0.0]; _LIMIT = __MON_LIMIT_S__; _N = [0]; _USED = {}
def _now(): return _T[0]
def _ev(msg):
    _N[0] += 1
    if _N[0] <= 400: print("⚡ [%7.3f s] %s" % (_T[0], msg), flush=True)
    elif _N[0] == 401: print("⚡ (hay más cambios de pines; no se muestran todos)", flush=True)
class _Fin(BaseException): pass
def _pressed(): return (_T[0] % 5) >= 2 and (_T[0] % 5) < 2.4
_WATCH = []; _LAST = [False]
import inspect as _insp
def _call(f, *args):
    # Como gpiozero: pasa el dispositivo solo si la función acepta un argumento.
    try: n = len([p for p in _insp.signature(f).parameters.values() if p.default is p.empty and p.kind in (p.POSITIONAL_ONLY, p.POSITIONAL_OR_KEYWORD)])
    except (TypeError, ValueError): n = 0
    return f(*args[:n])
def _edges():
    p = _pressed()
    if p == _LAST[0]: return
    _LAST[0] = p
    for w in list(_WATCH):
        try: w(p)
        except _Fin: raise
def _advance(s):
    end = _T[0] + max(0.0, float(s))
    while True:
        step = min(0.01, end - _T[0]) if _WATCH else end - _T[0]
        _T[0] += max(step, 0.0)
        if _WATCH: _edges()
        if _T[0] >= _LIMIT: raise _Fin()
        if _T[0] >= end - 1e-9: break
_real_time = _time.time; _t0 = _real_time()
_time.sleep = _advance
_time.time = lambda: _t0 + _T[0]
_time.monotonic = lambda: _T[0]
_time.perf_counter = lambda: _T[0]
def _ms(): return int(_T[0] * 1000)
def _us(): return int(_T[0] * 1000000)
_time.sleep_ms = lambda ms: _advance(ms / 1000)
_time.sleep_us = lambda us: _advance(us / 1000000)
_time.ticks_ms = _ms; _time.ticks_us = _us
_time.ticks_diff = lambda a, b: a - b
_time.ticks_add = lambda a, b: a + b
_real_input = _b.input
def _input(prompt=""):
    try: return _real_input(prompt)
    except EOFError: raise _Fin()
_b.input = _input

def _mod(name):
    m = types.ModuleType(name); sys.modules[name] = m; return m

# ── gpiozero ──
gz = _mod("gpiozero")
class _Dev:
    def __init__(self, pin=None, *a, **k):
        self.pin = pin; _USED[str(pin)] = type(self).__name__; self.closed = False
    def close(self): self.closed = True
    def __enter__(self): return self
    def __exit__(self, *a): self.close()
class _Out(_Dev):
    def __init__(self, pin=None, *a, active_high=True, initial_value=False, **k):
        super().__init__(pin); self._v = 0; _ev("GPIO %s: %s" % (pin, type(self).__name__))
        if initial_value: self.on()
    def _set(self, v):
        if v != self._v: self._v = v; _ev("GPIO %s → %s" % (self.pin, ("encendido" if v == 1 else "apagado") if v in (0, 1) else "%.0f%%" % (v * 100)))
    def on(self): self._set(1)
    def off(self): self._set(0)
    def toggle(self): self._set(0 if self._v else 1)
    @property
    def value(self): return self._v
    @value.setter
    def value(self, v): self._set(v)
    @property
    def is_lit(self): return bool(self._v)
    is_active = is_lit
    def blink(self, on_time=1, off_time=1, n=None, background=True, **k):
        _ev("GPIO %s parpadea (%.2f s encendido, %.2f s apagado%s)" % (self.pin, on_time, off_time, "" if n is None else ", %d veces" % n))
        if not background:
            for _ in range(n or 10**9): self.on(); _advance(on_time); self.off(); _advance(off_time)
    def pulse(self, *a, **k): _ev("GPIO %s pulsa (efecto respiración)" % self.pin)
class LED(_Out): pass
class PWMLED(_Out): pass
class Buzzer(_Out):
    def beep(self, *a, **k): _ev("GPIO %s zumbador pita" % self.pin)
class OutputDevice(_Out): pass
class DigitalOutputDevice(_Out): pass
class PWMOutputDevice(_Out): pass
class TonalBuzzer(_Out):
    def play(self, tone): _ev("GPIO %s nota %s" % (self.pin, tone))
    def stop(self): _ev("GPIO %s silencio" % self.pin)
class RGBLED(_Dev):
    def __init__(self, red=None, green=None, blue=None, *a, **k): super().__init__("%s,%s,%s" % (red, green, blue)); self._c = (0, 0, 0)
    @property
    def color(self): return self._c
    @color.setter
    def color(self, c): self._c = tuple(c); _ev("LED RGB → %s" % (self._c,))
    def on(self): self.color = (1, 1, 1)
    def off(self): self.color = (0, 0, 0)
class _In(_Dev):
    when_pressed = None; when_released = None; when_activated = None; when_deactivated = None; when_motion = None; when_no_motion = None
    def __init__(self, pin=None, *a, **k):
        super().__init__(pin); _ev("GPIO %s: %s (simulo que se activa de 2,0 a 2,4 s cada 5 s)" % (pin, type(self).__name__))
        def edge(p, d=self):
            if p: _ev("GPIO %s: activado" % d.pin)
            for f in ((d.when_pressed, d.when_activated, d.when_motion) if p else (d.when_released, d.when_deactivated, d.when_no_motion)):
                if f: _call(f, d)
        _WATCH.append(edge)
    @property
    def is_pressed(self): _advance(0.001); return _pressed()
    is_active = is_pressed
    motion_detected = is_pressed
    @property
    def value(self): return 1 if self.is_pressed else 0
    def wait_for_press(self, timeout=None):
        while not _pressed(): _advance(0.01)
        _ev("GPIO %s: pulsado" % self.pin)
        for f in (self.when_pressed, self.when_activated):
            if f: f()
        return True
    wait_for_active = wait_for_press
    wait_for_motion = wait_for_press
    def wait_for_release(self, timeout=None):
        while _pressed(): _advance(0.01)
        return True
    wait_for_inactive = wait_for_release
class Button(_In): pass
class MotionSensor(_In): pass
class LineSensor(_In): pass
class DigitalInputDevice(_In): pass
class DistanceSensor(_Dev):
    def __init__(self, echo=None, trigger=None, *a, max_distance=1, **k): super().__init__("%s/%s" % (echo, trigger)); _ev("sensor de distancia (eco %s, disparo %s)" % (echo, trigger))
    @property
    def distance(self): _advance(0.06); return round(0.2 + 0.15 * _math.sin(_T[0]), 3)
class LightSensor(_In): pass
class MCP3008(_Dev):
    def __init__(self, channel=0, *a, **k): super().__init__("ADC%s" % channel)
    @property
    def value(self): return round(0.5 + 0.4 * _math.sin(_T[0]), 3)
class Servo(_Dev):
    def __init__(self, pin=None, *a, **k): super().__init__(pin); self._v = 0; _ev("servo en GPIO %s" % pin)
    def min(self): self.value = -1
    def mid(self): self.value = 0
    def max(self): self.value = 1
    @property
    def value(self): return self._v
    @value.setter
    def value(self, v): self._v = v; _ev("servo (GPIO %s) → %s" % (self.pin, v))
class AngularServo(Servo):
    @property
    def angle(self): return self._v
    @angle.setter
    def angle(self, a): self._v = a; _ev("servo (GPIO %s) → %s°" % (self.pin, a))
class Motor(_Dev):
    def __init__(self, forward=None, backward=None, *a, **k): super().__init__("%s/%s" % (forward, backward))
    def forward(self, speed=1): _ev("motor adelante al %d%%" % (speed * 100))
    def backward(self, speed=1): _ev("motor atrás al %d%%" % (speed * 100))
    def stop(self): _ev("motor detenido")
class Robot(_Dev):
    def __init__(self, left=None, right=None, *a, **k): super().__init__("robot")
    def forward(self, speed=1): _ev("robot adelante")
    def backward(self, speed=1): _ev("robot atrás")
    def left(self, speed=1): _ev("robot gira a la izquierda")
    def right(self, speed=1): _ev("robot gira a la derecha")
    def stop(self): _ev("robot detenido")
class CPUTemperature:
    @property
    def temperature(self): return 48.5
def _pause():
    while True: _advance(0.1)
for _n, _v in list(locals().items()):
    if isinstance(_v, type) and not _n.startswith("_"): setattr(gz, _n, _v)
gz.Device = _Dev
import signal as _sig; _sig.pause = _pause

# ── RPi.GPIO ──
rpi = _mod("RPi"); G = _mod("RPi.GPIO"); rpi.GPIO = G
G.BCM = 11; G.BOARD = 10; G.OUT = 0; G.IN = 1; G.HIGH = 1; G.LOW = 0; G.PUD_UP = 22; G.PUD_DOWN = 21; G.PUD_OFF = 20
G.RISING = 31; G.FALLING = 32; G.BOTH = 33; G.RPI_INFO = {"P1_REVISION": 3, "TYPE": "Simulador"}
_gm = {}; _gv = {}
G.setmode = lambda m: _ev("modo de numeración %s" % ("BCM" if m == 11 else "BOARD"))
G.setwarnings = lambda f: None
def _setup(ch, mode, pull_up_down=20, initial=None):
    for c in (ch if isinstance(ch, (list, tuple)) else [ch]):
        _gm[c] = (mode, pull_up_down); _USED[str(c)] = "GPIO"; _ev("GPIO %s como %s" % (c, "SALIDA" if mode == 0 else "ENTRADA (simulo que se activa de 2,0 a 2,4 s cada 5 s)"))
        if initial is not None: _output(c, initial)
def _output(ch, v):
    for c in (ch if isinstance(ch, (list, tuple)) else [ch]):
        v2 = 1 if v else 0
        if _gm.get(c, (None,))[0] != 0: _ev("aviso: GPIO %s no se configuró como salida" % c)
        if _gv.get(c) != v2: _gv[c] = v2; _ev("GPIO %s → %s" % (c, "HIGH" if v2 else "LOW"))
def _input_pin(ch):
    _advance(0.001); mode, pud = _gm.get(ch, (1, 20))
    if mode == 0: return _gv.get(ch, 0)
    p = _pressed(); return (0 if p else 1) if pud == 22 else (1 if p else 0)
G.setup = _setup; G.output = _output; G.input = _input_pin
G.cleanup = lambda *a: _ev("GPIO limpio")
def _add_event(ch, edge, callback=None, bouncetime=None):
    _ev("evento en GPIO %s" % ch)
    if callback:
        pud = _gm.get(ch, (1, 20))[1]
        def w(p):
            high = (not p) if pud == 22 else p
            if edge == 33 or (edge == 31 and high) or (edge == 32 and not high): callback(ch)
        _WATCH.append(w)
G.add_event_detect = _add_event
G.add_event_callback = lambda ch, cb: _WATCH.append(lambda p: cb(ch))
G.remove_event_detect = lambda ch: None
G.event_detected = lambda ch: _pressed()
def _wait_for_edge(ch, edge, timeout=None):
    while not _pressed(): _advance(0.01)
    return ch
G.wait_for_edge = _wait_for_edge
class _PWM:
    def __init__(self, ch, f): self.ch = ch; self.f = f; _ev("PWM en GPIO %s a %s Hz" % (ch, f))
    def start(self, d): _ev("GPIO %s PWM al %s%%" % (self.ch, d))
    def ChangeDutyCycle(self, d): _ev("GPIO %s PWM al %s%%" % (self.ch, d))
    def ChangeFrequency(self, f): self.f = f
    def stop(self): _ev("GPIO %s PWM detenido" % self.ch)
G.PWM = _PWM

# ── MicroPython: machine, utime, network ──
mc = _mod("machine")
class Pin:
    OUT = 1; IN = 0; PULL_UP = 2; PULL_DOWN = 1; OPEN_DRAIN = 3; IRQ_RISING = 1; IRQ_FALLING = 2
    def __init__(self, id, mode=-1, pull=-1, value=None):
        self.id = id; self.mode = mode; self.pull = pull; self._v = 0; _USED[str(id)] = "Pin"
        _ev("Pin %s como %s" % (id, "SALIDA" if mode == 1 else "ENTRADA (simulo que se activa de 2,0 a 2,4 s cada 5 s)" if mode == 0 else "pin sin modo (para PWM, ADC…)"))
        if value is not None: self.value(value)
    def value(self, v=None):
        if v is None:
            if self.mode == 1: return self._v
            _advance(0.001); p = _pressed(); return (0 if p else 1) if self.pull == 2 else (1 if p else 0)
        v = 1 if v else 0
        if v != self._v: self._v = v; _ev("Pin %s → %s" % (self.id, v))
    __call__ = value
    def on(self): self.value(1)
    def off(self): self.value(0)
    high = on; low = off
    def toggle(self): self.value(0 if self._v else 1)
    def irq(self, handler=None, trigger=None, **k):
        _ev("interrupción en el Pin %s" % self.id)
        if handler: _WATCH.append(lambda p, s=self: handler(s))
class PWM:
    def __init__(self, pin, freq=None, duty_u16=None, **k): self.pin = pin; _ev("PWM en Pin %s" % getattr(pin, "id", pin))
    def freq(self, f=None): return 1000 if f is None else _ev("PWM frecuencia %s Hz" % f)
    def duty_u16(self, d=None): return 0 if d is None else _ev("PWM al %d%%" % (d * 100 // 65535))
    def duty(self, d=None): return 0 if d is None else _ev("PWM al %d%%" % (d * 100 // 1023))
    def deinit(self): pass
class ADC:
    ATTN_11DB = 3; WIDTH_12BIT = 3
    def __init__(self, pin, *a, **k): self.pin = pin
    def read_u16(self): return int(32768 + 26000 * _math.sin(_T[0]))
    def read(self): return int(2048 + 1600 * _math.sin(_T[0]))
    def atten(self, a): pass
    def width(self, w): pass
class I2C:
    def __init__(self, *a, **k): _ev("I2C iniciado (simulado: sin dispositivos)")
    def scan(self): return []
    def writeto(self, *a): pass
    def readfrom(self, addr, n): return bytes(n)
class SoftI2C(I2C): pass
class UART:
    def __init__(self, *a, **k): pass
    def write(self, b): print(b.decode() if isinstance(b, bytes) else b, end="")
    def read(self, *a): return None
    def any(self): return 0
class Timer:
    PERIODIC = 1; ONE_SHOT = 0
    def __init__(self, *a, **k): pass
    def init(self, *a, **k): _ev("temporizador iniciado (simulado)")
    def deinit(self): pass
class _WDT:
    def __init__(self, *a, **k): pass
    def feed(self): pass
for _n in ("Pin", "PWM", "ADC", "I2C", "SoftI2C", "UART", "Timer"): setattr(mc, _n, globals()[_n])
mc.WDT = _WDT
mc.freq = lambda f=None: 125000000
mc.reset = lambda: (_ for _ in ()).throw(_Fin())
mc.unique_id = lambda: b"MONSIM01"
mc.lightsleep = lambda ms=0: _advance(ms / 1000); mc.deepsleep = lambda ms=0: _advance(ms / 1000)
ut = _mod("utime")
for _n in ("sleep", "sleep_ms", "sleep_us", "ticks_ms", "ticks_us", "ticks_diff", "ticks_add", "time", "localtime"): setattr(ut, _n, getattr(_time, _n))
nw = _mod("network"); nw.STA_IF = 0; nw.AP_IF = 1
class _WLAN:
    def __init__(self, i=0): self._on = False
    def active(self, v=None): return True
    def connect(self, ssid, pw=None): _ev("WiFi: conectando a «%s» (simulado)" % ssid); _advance(0.8); self._on = True
    def isconnected(self): return self._on
    def ifconfig(self): return ("192.168.1.50", "255.255.255.0", "192.168.1.1", "8.8.8.8")
    def disconnect(self): self._on = False
    def status(self): return 3 if self._on else 0
nw.WLAN = _WLAN
np = _mod("neopixel")
class NeoPixel:
    def __init__(self, pin, n, *a, **k): self.n = n; self._p = [(0, 0, 0)] * n
    def __setitem__(self, i, c): self._p[i] = c
    def __getitem__(self, i): return self._p[i]
    def __len__(self): return self.n
    def fill(self, c): self._p = [c] * self.n
    def write(self): _ev("NeoPixel: %s" % (self._p[:8],))
np.NeoPixel = NeoPixel

def _resumen():
    print("\n── Simulación de Mon Code terminada: %.1f s simulados." % _T[0])
    if _USED: print("   Pines usados: " + ", ".join("%s (%s)" % (k, v) for k, v in list(_USED.items())[:20]))
    print("   Es una simulación: en la placa real revisa conexiones y voltajes.")

sys.argv = ["main.py"]
_src = open("__MON_MAIN__", encoding="utf-8").read()
try:
    exec(compile(_src, "__MON_MAIN__", "exec"), {"__name__": "__main__", "__file__": "__MON_MAIN__"})
except _Fin:
    pass
except KeyboardInterrupt:
    pass
_resumen()
`;
