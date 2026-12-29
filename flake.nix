{
  description = "whist: Open-source Go + WebAssembly Classic Partnership Whist card game with PIMC AI bots and WebGL2 table";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  };

  outputs = {
    self,
    nixpkgs,
  }: let
    supportedSystems = ["x86_64-linux" "aarch64-linux" "x86_64-darwin" "aarch64-darwin"];
    forEachSupportedSystem = f:
      nixpkgs.lib.genAttrs supportedSystems (system:
        f {
          pkgs = import nixpkgs {inherit system;};
          inherit system;
        });
  in {
    devShells = forEachSupportedSystem ({pkgs, ...}: {
      default = pkgs.mkShell {
        packages = with pkgs; [
          go
          go-tools
          go-task
          nodejs
          git
          python3
          python3Packages.pillow
        ];
        shellHook = ''
          if [ -d .git ] && [ -d .githooks ]; then
            git config core.hooksPath .githooks
          fi
        '';
      };
    });

    packages = forEachSupportedSystem ({pkgs, ...}: {
      default = pkgs.buildGoModule {
        pname = "whist-sim";
        version = "1.0.0";
        src = ./.;
        vendorHash = null;
        env = {
          CGO_ENABLED = "0";
        };
        subPackages = ["cmd/whist-sim"];
        ldflags = ["-s" "-w" "-X main.version=1.0.0"];
      };
      whist-mcp = pkgs.buildGoModule {
        pname = "whist-mcp";
        version = "1.0.0";
        src = ./.;
        vendorHash = null;
        env = {
          CGO_ENABLED = "0";
        };
        subPackages = ["cmd/whist-mcp"];
        ldflags = ["-s" "-w"];
      };
    });

    checks = forEachSupportedSystem ({system, ...}: {
      package = self.packages.${system}.default;
      mcp = self.packages.${system}.whist-mcp;
    });
  };
}
