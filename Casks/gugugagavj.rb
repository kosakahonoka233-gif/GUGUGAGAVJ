cask "gugugagavj" do
  arch arm: "arm64"

  version "1.2.0"
  sha256 :no_check

  url "https://github.com/kosakahonoka233-gif/GUGUGAGAVJ/releases/download/v#{version}/GUGUGAGAVJ-#{version}-#{arch}-mac.zip"
  name "GUGUGAGAVJ"
  name "ググガガVJ"
  desc "Lightweight GPU-accelerated 4-Deck WebGL2 VJ Studio with Anisong Shazam, Pro DJ Link & Web MIDI"
  homepage "https://github.com/kosakahonoka233-gif/GUGUGAGAVJ"

  depends_on arch: :arm64

  app "GUGUGAGAVJ.app"

  postflight do
    system_command "/usr/bin/xattr",
                   args: ["-cr", "#{appdir}/GUGUGAGAVJ.app"],
                   sudo: false
  end

  zap trash: [
    "~/Library/Application Support/lumina-vj",
    "~/Library/Application Support/GUGUGAGAVJ",
    "~/Library/Preferences/studio.gugugagavj.desktop.plist",
    "~/Library/Saved Application State/studio.gugugagavj.desktop.savedState",
  ]
end
