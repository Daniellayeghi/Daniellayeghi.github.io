#include <stdio.h>
extern int enzyme_dup;
extern double __enzyme_fwddiff(void *, ...);

double square(double x) { return x*x; }
double dsquare(double x) {
  return __enzyme_fwddiff((void *)square, enzyme_dup, x, 1.0);
}
double balance(double a, double u) {
  return 2*a - u + 8*(a < 0 ? a : 0);
}
double dacc(double a, double u) {
  double Fa = __enzyme_fwddiff((void *)balance, enzyme_dup, a, 1.0, enzyme_dup, u, 0.0);
  double Fu = __enzyme_fwddiff((void *)balance, enzyme_dup, a, 0.0, enzyme_dup, u, 1.0);
  return -Fu/Fa;
}
int main(void) { printf("%g %g\n", dsquare(3), dacc(-1,-10)); }
