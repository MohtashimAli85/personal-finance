# Source this before building for Android: `source tauri/env.sh`
export JAVA_HOME=/opt/homebrew/opt/openjdk@17
export ANDROID_HOME=/opt/homebrew/share/android-commandlinetools
export NDK_HOME="$ANDROID_HOME/ndk/27.3.13750724"
export PATH="$ANDROID_HOME/cmake/3.31.6/bin:$ANDROID_HOME/platform-tools:$JAVA_HOME/bin:$PATH"

NDK_BIN="$NDK_HOME/toolchains/llvm/prebuilt/darwin-x86_64/bin"
export AR_aarch64_linux_android="$NDK_BIN/llvm-ar"
export RANLIB_aarch64_linux_android="$NDK_BIN/llvm-ranlib"

SHIMS="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)/.ndk-shims"
mkdir -p "$SHIMS"
ln -sf "$NDK_BIN/llvm-ar" "$SHIMS/aarch64-linux-android-ar"
ln -sf "$NDK_BIN/llvm-ranlib" "$SHIMS/aarch64-linux-android-ranlib"

export PATH="$NDK_BIN:$SHIMS:$PATH"
