// Offline CREATE2 salt search. GCC, little endian, OpenMP. Verify candidates with ethers.
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef uint64_t V __attribute__((vector_size(64)));
#define ROT(a,n) (((a)<<(n))|((a)>>(64-(n))))
static void permute(V a[25]){
 static const uint64_t rc[24]={1,0x8082,0x800000000000808a,0x8000000080008000,0x808b,0x80000001,0x8000000080008081,0x8000000000008009,0x8a,0x88,0x80008009,0x8000000a,0x8000808b,0x800000000000008b,0x8000000000008089,0x8000000000008003,0x8000000000008002,0x8000000000000080,0x800a,0x800000008000000a,0x8000000080008081,0x8000000000008080,0x80000001,0x8000000080008008};
 static const int r[]={0,1,62,28,27,36,44,6,55,20,3,10,43,25,39,41,45,15,21,8,18,2,61,56,14};
 for(int k=0;k<24;k++){
 V b[25],c[5];
 #pragma GCC unroll 5
 for(int x=0;x<5;x++)c[x]=a[x]^a[x+5]^a[x+10]^a[x+15]^a[x+20];
 #pragma GCC unroll 25
 for(int j=0;j<25;j++){
 int x=j%5,y=j/5;
 V v=a[j]^c[(x+4)%5]^ROT(c[(x+1)%5],1);
 b[y+5*((2*x+3*y)%5)]=j?ROT(v,r[j]):v;
 }
 #pragma GCC unroll 25
 for(int j=0;j<25;j++){
 int x=j%5,p=j-x;
 a[j]=b[j]^((~b[p+(x+1)%5])&b[p+(x+2)%5]);
 }
 a[0]^=rc[k];
 }
}
int main(int argc,char **argv){
 if(argc!=3||strlen(argv[1])!=64||strlen(argv[2])!=6)return 1;
 uint64_t base[25]={0};unsigned char *p=(unsigned char*)base;
 char *prefix="ff4e59b44847b379578588920ca78fbf26c0b4956c";
 for(int i=0;i<21;i++)sscanf(prefix+2*i,"%2hhx",p+i);
 for(int i=0;i<32;i++)sscanf(argv[1]+2*i,"%2hhx",p+53+i);
 p[85]=1;p[135]=128;
 uint32_t target=strtoul(argv[2],NULL,16);
 #pragma omp parallel for schedule(dynamic,65536)
 for(uint64_t n=0;n<4294967296ULL;n+=8){
 V a[25]={0};
 for(int j=0;j<17;j++)a[j]+=base[j];
 for(int i=0;i<8;i++)a[6][i]|=(uint64_t)__builtin_bswap32(n+i)<<8;
 permute(a);
 for(int i=0;i<8;i++)if((__builtin_bswap64(a[3][i])&0xffffff)==target){
 printf("%lu\n",(unsigned long)n+i);fflush(stdout);
 }
 }
}
