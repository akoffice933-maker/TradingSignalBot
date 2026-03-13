Set f=CreateObject(\"Scripting.FileSystemObject\"):Set s=f.OpenTextFile(\"main.py\",1):c=s.ReadAll:s.Close:c=Replace(c,\"makdir\",\"mkdir\"):Set s=f.OpenTextFile(\"main.py\",2):s.Write c:s.Close  
