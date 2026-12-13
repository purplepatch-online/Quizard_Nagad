import os

def fix_imports(root_dir):
    for dirpath, dirnames, filenames in os.walk(root_dir):
        for filename in filenames:
            if filename.endswith(('.js', '.jsx')):
                filepath = os.path.join(dirpath, filename)
                with open(filepath, 'r', encoding='utf-8') as f:
                    content = f.read()

                # Find imports from DataContext
                # Target: src/context/DataContext.js
                # Current file: dirpath/filename
                
                if 'src/context/DataContext' in content or '@/context/DataContext' in content:
                    # Calculate relative path from dirpath to src/context/DataContext.js
                    # Root is current working directory
                    rel_to_root = os.path.relpath('src/context/DataContext', dirpath)
                    # relpath on windows uses backslashes
                    rel_to_root = rel_to_root.replace('\\', '/')
                    
                    if not rel_to_root.startswith('.'):
                        rel_to_root = './' + rel_to_root

                    new_content = content.replace('@/context/DataContext.js', rel_to_root)
                    new_content = new_content.replace('@/context/DataContext', rel_to_root)
                    new_content = new_content.replace('src/context/DataContext', rel_to_root)
                    
                    if new_content != content:
                        with open(filepath, 'w', encoding='utf-8') as f:
                            f.write(new_content)
                        print(f"Fixed {filepath}")

fix_imports('src')
